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

#include "OptimizationDriver.H"
#include "EvaluationPool.H"
#include "solver/ParallelFor.H"
#include "ClosureGuard.H"
#include "ResponseExtractor.H"
#include "result/ResultEmitter.H"
#include "postProcessing/PostProcessor.H"
#include "solver/ActiveSetQP.H"
#include "solver/IntegerSearch.H"
#include "solver/MADS.H"
#include "solver/NelderMead.H"
#include "solver/BayesOpt.H"
#include "solver/SQP.H"
#include "streams/StreamOverrides.H"

#include "thermo/RecordResolver.H"
#include <algorithm>
#include <cmath>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <limits>
#include <memory>
#include <sstream>
#include <stdexcept>

namespace Choupo {

namespace {

// Parse "<a>.<b>" -> {a, b}.  Throws if the dot is missing.
std::pair<std::string, std::string> splitDot(const std::string& s,
                                             const std::string& ctx)
{
    const auto dot = s.find('.');
    if (dot == std::string::npos || dot == 0 || dot + 1 == s.size())
        throw std::runtime_error(ctx + ": expected '<a>.<b>', got '" + s + "'");
    return {s.substr(0, dot), s.substr(dot + 1)};
}

// Extract the objective scalar from the (possibly post-processed) result.
scalar extractObjective(const SimulationResult& r,
                        OptimizationDriver::Kind kind,
                        const std::string& path,
                        const std::vector<OptimizationDriver::ObjTerm>& terms)
{
    using Kind = OptimizationDriver::Kind;

    switch (kind)
    {
        case Kind::WeightedSum:
        {
            //  The responses each simulation already extracts, summed in the
            //  order written (one term, weight 1 is bit-equal to the plain kpi).
            scalar total = 0;
            for (const auto& t : terms)
            {
                scalar v;
                try { v = extractResponse(r, t.path, "optimization"); }
                catch (const std::exception& e)
                {
                    throw std::runtime_error("objective weightedSum: term '"
                        + t.path + "' is not a response of this run ("
                        + e.what() + ")");
                }
                const Dimensions dv = expectedResponseDimensions(r, t.path);
                if (!dv.isDimensionless()
                    && !(t.weightHasDims
                         && t.weightDims == Dims::dimensionless / dv))
                    throw std::runtime_error("objective weightedSum: term '"
                        + t.path + "' is dimensional; its weight must carry"
                        " the inverse unit (e.g. `weight [0 0 1 0 -1] 1;` for a molar flow), a bare"
                        " number would add unlike quantities");
                total += t.weight * v;
            }
            return total;
        }

        case Kind::Kpi:
        case Kind::Stream:
            // The shared dotted-path resolver handles both (unit KPI and
            // stream field) in canonical SI -- one taxonomy for every driver.
            return extractResponse(r, path, "optimization");

        case Kind::Cost:
        {
            auto [unit, field] = splitDot(path, "objective.path (cost)");
            auto itC = r.costs.find(unit);
            if (itC == r.costs.end())
                throw std::runtime_error("optimization: unit '" + unit
                    + "' has no costs in this result -- did the post chain run?");
            const auto& c = itC->second;
            if (field == "purchasedCost"  ) return c.purchasedCost;
            if (field == "bareModuleCost" ) return c.bareModuleCost;
            if (field == "totalModuleCost") return c.totalModuleCost;
            throw std::runtime_error("optimization: unknown cost field '"
                + field + "' (allowed: purchasedCost, bareModuleCost,"
                          " totalModuleCost)");
        }

        case Kind::CostTotal:
        {
            // path selects which total: "purchasedCost", "bareModuleCost",
            // or "totalModuleCost".  We sum across all units in result.costs.
            if (r.costs.empty())
                throw std::runtime_error("optimization: result.costs is empty"
                    " -- did the post chain run with a costing pass?");
            scalar total = 0;
            for (const auto& [u, c] : r.costs)
            {
                if (path == "purchasedCost"  ) total += c.purchasedCost;
                else if (path == "bareModuleCost" ) total += c.bareModuleCost;
                else if (path == "totalModuleCost") total += c.totalModuleCost;
                else throw std::runtime_error("optimization: costTotal path '"
                    + path + "' must be one of purchasedCost / bareModuleCost"
                            " / totalModuleCost");
            }
            return total;
        }
    }
    return std::numeric_limits<scalar>::quiet_NaN();  // unreachable
}

} // anonymous namespace

std::string OptimizationDriver::EvaluationLedger::byCause() const
{
    return "did not converge " + std::to_string(notConverged)
         + ", simulator threw " + std::to_string(threw)
         + ", non-finite " + std::to_string(nonFinite)
         + (closure > 0 ? ", closure violated " + std::to_string(closure)
                        : std::string())
         + (crashed > 0 ? ", evaluation crashed " + std::to_string(crashed)
                        : std::string())
         + (timedOut > 0 ? ", evaluation past its CPU limit " + std::to_string(timedOut)
                         : std::string());
}

void OptimizationDriver::EvaluationLedger::add(const EvaluationLedger& o)
{
    total        += o.total;
    notConverged += o.notConverged;
    threw        += o.threw;
    nonFinite    += o.nonFinite;
    closure      += o.closure;
    crashed      += o.crashed;
    timedOut     += o.timedOut;
}

std::string OptimizationDriver::describePoint(const std::vector<scalar>& xUser) const
{
    std::ostringstream os;
    os << std::setprecision(6);
    for (std::size_t i = 0; i < vars_.size() && i < xUser.size(); ++i)
        os << (i ? ", " : "") << vars_[i].path << " = " << xUser[i];
    for (const auto& [fp, fv] : fixedVars_)
        os << (os.str().empty() ? "" : ", ") << fp << " = " << fv << " (fixed)";
    return os.str();
}

//  Count one failed evaluation by cause and SAY it, with the point it failed
//  at -- after the evaluator has restored the console it silenced, so the
//  line reaches the reader that the inner chatter does not.
void OptimizationDriver::noteFailedEvaluation(Fail kind, const std::string& cause,
                                              const std::vector<scalar>& xUser)
{
    switch (kind)
    {
        case Fail::NotConverged: ++ledger_.notConverged; break;
        case Fail::Threw:        ++ledger_.threw;        break;
        case Fail::NonFinite:    ++ledger_.nonFinite;    break;
        case Fail::Closure:      ++ledger_.closure;      break;
        case Fail::Crashed:      ++ledger_.crashed;      break;
        case Fail::TimedOut:     ++ledger_.timedOut;     break;
        case Fail::None:         return;
    }
    if (kind == Fail::Closure && !closureKeysSaid_.insert(closureKeyLast_).second)
        return;       // counted; the cause was already printed once with its point
    std::cout << "  [evaluation " << ledger_.total << "] FAILED -- " << cause
              << "  (" << describePoint(xUser) << ")\n";
}

void OptimizationDriver::sayClosureUnpublishedOnce()
{
    if (closureNoteDone_) return;
    closureNoteDone_ = true;
    //  clog, not cerr: the evaluator has swapped cerr into its sink, and the
    //  stdout of an existing case must not move.
    std::clog << "[closure guard] this case's run publishes no mass or"
                 " element closure at an evaluation (steady reports run"
                 " after the optimiser): the evaluations are NOT"
                 " closure-checked here; the replay at the optimum is"
                 " checked by the balance reports.\n";
}

bool OptimizationDriver::closureViolated(const SimulationResult& r, std::string& cause,
                                         bool* unpublished)
{
    const ClosureReading cr = readClosure(r);
    if (!cr.published)
    {
        if (unpublished) *unpublished = true;
        else sayClosureUnpublishedOnce();
        return false;
    }
    if (cr.worst <= closureBand()) return false;
    std::ostringstream o;
    o << std::scientific << std::setprecision(4)
      << "the run's own closure " << cr.key << " = " << cr.worst
      << " exceeds the conservation band " << closureBand()
      << " (reporting::massBandPct): the run creates or loses matter, so its"
         " objective is not a result";
    cause = o.str();
    closureKeyLast_ = cr.key;
    return true;
}

void OptimizationDriver::checkReplayClosure(const SimulationResult& r) const
{
    const ClosureReading cr = readClosure(r);
    if (cr.published && cr.worst > closureBand())
    {
        std::ostringstream o;
        o << std::scientific << std::setprecision(4)
          << "OptimizationDriver: the replay at the best point violates"
             " conservation (" << cr.key << " = " << cr.worst << " > "
          << closureBand() << ") -- this is NOT an optimum and none is"
             " reported.  The objective rewards a state in which the model"
             " creates or loses matter; add the closure as a constraint"
             " (`constraints ( { kpi <unit>." << cr.key << "; atMost "
          << closureBand() << "; } );` under sqp or mads) or restrict the"
             " variable ranges.";
        throw std::runtime_error(o.str());
    }
}

void OptimizationDriver::checkReplayAnswer(const SimulationResult& r,
                                           const std::string&      method) const
{
    const std::string head = "OptimizationDriver(" + method + "): the replay at the"
                             " best point is NOT the solution reported -- ";
    const std::string tail = ".  The same inputs gave two answers (another steady"
                             " state, or a run that is not reproducible): no result"
                             " is published.";
    std::ostringstream o;
    o << std::scientific << std::setprecision(6);
    const scalar f = extractObjective(r, objKind_, objPath_, objTerms_);
    if (!(std::abs(f - lastF_) <= 1.0e-3 * std::max(std::abs(f), std::abs(lastF_)) + 1.0e-9))
    {
        o << "objective " << lastF_ << " reported, " << f << " replayed";
        throw std::runtime_error(head + o.str() + tail);
    }
    if (!lastFeasible_) return;
    for (const auto& c : constraints_)
    {
        const ConstraintEval e = evaluateConstraint(c, r, "the replay");
        const scalar over = e.residual * std::max({ std::abs(c.rhs), c.tol, 1.0e-12 });
        if (e.evaluated && over <= std::max(1.0e-3 * std::abs(c.rhs), c.tol)) continue;
        o << "'" << c.path << "' ";
        if (e.evaluated) o << "= " << e.value << " violates " << c.opWord() << " " << c.rhs;
        else             o << "is not published";
        throw std::runtime_error(head + o.str() + tail);
    }
}

//  The objective reader with external linkage (C587 S-B4a: the relaxed column design reads the
//  run's publication through the same function, weights' dimensions checked).
scalar readObjective(const SimulationResult& r, OptimizationDriver::Kind kind,
                     const std::string& path,
                     const std::vector<OptimizationDriver::ObjTerm>& terms)
{ return extractObjective(r, kind, path, terms); }

OptimizationDriver::OptimizationDriver(const DictPtr& d,
                                       const std::string& methodIfOmitted)
  : outerDict_(d), methodIfOmitted_(methodIfOmitted)
{
    const std::string method = d->lookupWordOrDefault("method", methodIfOmitted);
    if      (method == "nelderMead") method_ = Method::NelderMead;
    else if (method == "sqp")        method_ = Method::Sqp;
    else if (method == "mads")       method_ = Method::Mads;
    else if (method == "bayesian")   method_ = Method::Bayesian;
    else if (method == "interiorPoint") method_ = Method::InteriorPoint;
    else if (method == "columnRelaxation") method_ = Method::ColumnRelaxation;
    else throw std::runtime_error("OptimizationDriver: method must be"
        " 'nelderMead', 'sqp', 'mads', 'bayesian', 'interiorPoint' or 'columnRelaxation'"
        " (got '" + method + "')");

    // -----------------------------------------------------------------
    //  variables  ( {path; min; max; initial;}... );
    // -----------------------------------------------------------------
    auto varList = d->lookupDictList("variables");
    if (varList.empty())
        throw std::runtime_error("OptimizationDriver: 'variables' list is empty");
    vars_.reserve(varList.size());
    for (const auto& v : varList)
    {
        Var var;
        var.path  = v->lookupWord("path");
        var.isInt = v->found("integer")
                 && v->lookupWordOrDefault("integer", "true") == "true";
        var.lo    = v->lookupScalar("min");
        var.hi    = v->lookupScalar("max");
        // An integer variable is ENUMERATED (every value runs), so it needs
        // no starting guess; a declared one is still validated.
        //  C435: `initial` is OPTIONAL and defaults to the variable's value
        //  in the case, read in run() through the path the driver then
        //  writes.  A start is ONE fact; the outerDict restates it only to
        //  differ from the case (and then both are printed).
        var.hasX0 = var.isInt || v->found("initial");
        var.x0    = var.isInt ? v->lookupScalarOrDefault("initial", var.lo)
                              : (var.hasX0 ? v->lookupScalar("initial") : 0.0);
        var.x0Source = v->found("initial") ? "outerDict initial" : "";
        if (var.lo >= var.hi)
            throw std::runtime_error("OptimizationDriver: variable '"
                + var.path + "': min must be < max");
        if (var.hasX0 && (var.x0 < var.lo || var.x0 > var.hi))
            throw std::runtime_error("OptimizationDriver: variable '"
                + var.path + "': initial value out of [min, max]");
        if (var.isInt
            && (var.lo != std::floor(var.lo) || var.hi != std::floor(var.hi)))
            throw std::runtime_error("OptimizationDriver: integer variable '"
                + var.path + "': min/max must be whole numbers");
        vars_.push_back(var);
    }

    // -----------------------------------------------------------------
    //  objective { kind; path; sense; }
    // -----------------------------------------------------------------
    auto obj = d->subDict("objective");
    const std::string k = obj->lookupWord("kind");
    if      (k == "kpi"      ) objKind_ = Kind::Kpi;
    else if (k == "stream"   ) objKind_ = Kind::Stream;
    else if (k == "cost"     ) objKind_ = Kind::Cost;
    else if (k == "costTotal") objKind_ = Kind::CostTotal;
    else if (k == "weightedSum") objKind_ = Kind::WeightedSum;
    else throw std::runtime_error("OptimizationDriver: objective.kind must be"
        " one of: kpi, stream, cost, costTotal, weightedSum (got '" + k + "')");

    if (objKind_ == Kind::WeightedSum)
    {
        //  terms ( { kpi <response>; weight <w> [unit]; } ... ) -- every method
        //  reads the same sum (C587 S-B4o).
        if (!obj->found("terms") || obj->lookupDictList("terms").empty())
            throw std::runtime_error("OptimizationDriver: objective weightedSum"
                " needs a non-empty `terms ( { kpi <response>; weight <w>; } ... );`");
        std::string shown;
        for (const auto& td : obj->lookupDictList("terms"))
        {
            ObjTerm t;
            t.path   = td->lookupWord("kpi");
            t.weight = td->lookupScalar("weight");
            if (td->hasDimensions("weight"))
            {
                t.weightHasDims = true;
                t.weightDims    = td->dimensionsOf("weight");
            }
            for (const auto& o : objTerms_)
                if (o.path == t.path)
                    throw std::runtime_error("OptimizationDriver: objective"
                        " weightedSum names '" + t.path + "' twice");
            if (!shown.empty()) shown += " + ";
            std::ostringstream w; w << t.weight;
            shown += w.str() + "*" + t.path;
            objTerms_.push_back(std::move(t));
        }
        objPath_ = "weightedSum: " + shown;
    }
    else
        objPath_ = obj->lookupWord("path");

    const std::string sense = obj->lookupWordOrDefault("sense", "minimise");
    if      (sense == "minimise") objSense_ = Sense::Minimise;
    else if (sense == "maximise") objSense_ = Sense::Maximise;
    else throw std::runtime_error("OptimizationDriver: objective.sense must be"
        " 'minimise' or 'maximise' (got '" + sense + "')");

    // -----------------------------------------------------------------
    //  options { maxIter; tolX; tolF; simplexInit; }
    // -----------------------------------------------------------------
    if (d->found("options"))
    {
        auto op = d->subDict("options");
        if (op->found("maxIter")    ) maxIter_     = static_cast<int>(op->lookupScalar("maxIter"));
        if (op->found("tolX")       ) tolX_        = op->lookupScalar("tolX");
        if (op->found("tolF")       ) tolF_        = op->lookupScalar("tolF");
        if (op->found("simplexInit")) simplexInit_ = op->lookupScalar("simplexInit");
        if (op->found("fdStep")     ) fdStep_      = op->lookupScalar("fdStep");
        if (op->found("maxEvaluations")) madsMaxEval_ = static_cast<int>(op->lookupScalar("maxEvaluations"));
        if (op->found("seed")       ) madsSeed_    = static_cast<int>(op->lookupScalar("seed"));
        if (op->found("initialPollSize")) madsPoll0_ = op->lookupScalar("initialPollSize");
        if (op->found("tau")        ) madsTau_     = op->lookupScalar("tau");
        //  C587 A.5: the search step; `none` is the default (no number moves).
        if (op->found("search"))
        {
            const std::string w = op->lookupWord("search");
            if (w != "none" && method_ != Method::Mads)
                throw std::runtime_error("OptimizationDriver: options.search is built"
                    " for `method mads` only");
            if      (w == "none")        madsSearch_ = 0;
            else if (w == "speculative") madsSearch_ = 1;
            else if (w == "quadratic")   madsSearch_ = 2;
            else throw std::runtime_error("OptimizationDriver: options.search must be"
                    " `none`, `speculative` or `quadratic` (got '" + w + "')");
        }
        //  C587 A.6: the pool is active when either key is declared; with
        //  neither, today's run, bit for bit.
        if (op->found("evaluationBlock") || op->found("threads")
            || op->found("evaluationCpuLimit"))
        {
            //  C587 S-A5: the pool serves `mads`, the finite-difference
            //  gradients of `sqp` / `interiorPoint` and the integer
            //  enumeration of any method (an integer variable declared).
            bool anyInt = false;
            for (const auto& v : vars_) anyInt = anyInt || v.isInt;
            const bool servesMethod = method_ == Method::Mads || method_ == Method::Sqp
                                   || method_ == Method::InteriorPoint
                                   || (anyInt && method_ == Method::NelderMead);
            if (!servesMethod || (anyInt && method_ == Method::Bayesian))
                throw std::runtime_error("OptimizationDriver: options.evaluationBlock,"
                    " threads and evaluationCpuLimit serve `method mads`, the finite-"
                    "difference gradients of `sqp` and `interiorPoint`, and the integer"
                    " enumeration of `nelderMead`, `sqp` and `interiorPoint` (a variable"
                    " with `integer;`); `nelderMead` without an integer variable and"
                    " `bayesian` do not evaluate in the pool");
            if (op->found("evaluationBlock"))
            {
                const scalar b = op->lookupScalar("evaluationBlock");
                if (!(b >= 1.0) || b != std::floor(b))
                    throw std::runtime_error("OptimizationDriver: options.evaluationBlock"
                        " must be a whole number >= 1 (got " + std::to_string(b) + ")");
                madsBlock_ = static_cast<int>(b);
            }
            if (op->found("threads"))
            {
                const scalar t = op->lookupScalar("threads");
                if (!(t >= 1.0) || t != std::floor(t))
                    throw std::runtime_error("OptimizationDriver: options.threads must be"
                        " a whole number >= 1 (got " + std::to_string(t) + ")");
                madsThreads_ = static_cast<int>(t);
            }
            if (op->found("evaluationCpuLimit"))
            {
                madsCpuLimit_ = op->lookupScalar("evaluationCpuLimit");
                if (!(madsCpuLimit_ >= 0.0))
                    throw std::runtime_error("OptimizationDriver: options.evaluationCpuLimit"
                        " is CPU seconds of one evaluation, >= 0 (0 = none)");
            }
            if (op->found("evaluationCpuLimit") && !op->found("evaluationBlock")
                && !op->found("threads"))
                throw std::runtime_error("OptimizationDriver: options.evaluationCpuLimit"
                    " limits a forked evaluation: declare `evaluationBlock` or `threads`"
                    " too (the pool is what forks)");
            madsPool_ = true;
        }
        if (op->found("fdMode"))
        {
            const std::string m = op->lookupWord("fdMode");
            if      (m == "forward") { fdCentral_ = false; fdAuto_ = false; }
            else if (m == "central") { fdCentral_ = true;  fdAuto_ = false; }
            else if (m == "auto")    { fdCentral_ = false; fdAuto_ = true;  }
            else throw std::runtime_error("OptimizationDriver: options.fdMode"
                " must be 'forward', 'central' or 'auto' (got '" + m + "')");
        }
        if (op->found("hessianUpdate"))
        {
            //  C649: the quasi-Newton update of the SQP's Lagrangian Hessian.
            //  bfgs (default, today's run) or dfp; both damped by Powell's rule.
            if (method_ != Method::Sqp)
                throw std::runtime_error("OptimizationDriver: options.hessianUpdate"
                    " chooses the quasi-Newton update of `method sqp;` only");
            const std::string m = op->lookupWord("hessianUpdate");
            if      (m == "bfgs") dfpUpdate_ = false;
            else if (m == "dfp")  dfpUpdate_ = true;
            else throw std::runtime_error("OptimizationDriver: options.hessianUpdate"
                " must be 'bfgs' or 'dfp' (got '" + m + "')");
        }
        if (op->found("ipTol")) ipTol_ = op->lookupScalar("ipTol");
        for (const char* key : {"integerSearch", "enumerateUpTo", "maxSubproblems", "integerStarts"})
        {
            if (!op->found(key)) continue;
            bool anyI = false;
            for (const auto& v : vars_) anyI = anyI || v.isInt;
            if (!anyI || (method_ != Method::Sqp && method_ != Method::InteriorPoint
                          && method_ != Method::NelderMead))
                throw std::runtime_error("OptimizationDriver: options." + std::string(key)
                    + " serves an `integer` variable under `sqp`, `interiorPoint` or"
                      " `nelderMead` (`mads` searches integers itself)");
            if (intSearch_.empty()) intSearch_ = "auto";
            if (std::string(key) == "integerSearch")
            {
                intSearch_ = op->lookupWord(key);
                if (intSearch_ != "auto" && intSearch_ != "exhaustive" && intSearch_ != "neighbourhood")
                    throw std::runtime_error("OptimizationDriver: options.integerSearch must be"
                        " `auto`, `exhaustive` or `neighbourhood` (got '" + intSearch_ + "')");
                continue;
            }
            const scalar v = op->lookupScalar(key);
            if (!(v >= 1.0) || v != std::floor(v))
                throw std::runtime_error("OptimizationDriver: options." + std::string(key)
                    + " must be a whole number >= 1 (got " + std::to_string(v) + ")");
            if      (std::string(key) == "enumerateUpTo")  intEnumerateUpTo_ = static_cast<long>(v);
            else if (std::string(key) == "maxSubproblems") intMaxSub_ = static_cast<int>(v);
            else                                           intStarts_ = static_cast<int>(v);
        }
        if (op->found("gradientAudit"))
        {
            if (method_ != Method::ColumnRelaxation)
                throw std::runtime_error("OptimizationDriver: options.gradientAudit serves"
                    " `method columnRelaxation;` only");
            relaxAudit_ = op->lookupWordOrDefault("gradientAudit", "false") == "true";
        }
        if (op->found("hessian"))
        {
            if (method_ != Method::ColumnRelaxation)
                throw std::runtime_error("OptimizationDriver: options.hessian serves"
                    " `method columnRelaxation;` only");
            const std::string h = op->lookupWord("hessian");
            if (h == "rowSecant") relaxRowSecant_ = true;
            else if (h == "bfgs") relaxRowSecant_ = false;
            else throw std::runtime_error("OptimizationDriver: options.hessian must be"
                " 'rowSecant' or 'bfgs' (got '" + h + "')");
        }
        bool anyIntVar = false;
        for (const auto& v : vars_) anyIntVar = anyIntVar || v.isInt;
        if (madsPool_ && fdAuto_ && !anyIntVar && method_ != Method::Mads)
            throw std::runtime_error("OptimizationDriver: `fdMode auto` keeps its noise"
                " state inside the SQP loop and is not evaluated in the pool; use"
                " `fdMode forward` or `central` with evaluationBlock / threads");
    }

    // -----------------------------------------------------------------
    //  constraints  ( { kpi <path>; atMost|atLeast|equals <rhs>; tol <x>; } ... );
    //  (SQP only -- the active-set machinery needs constraints; Nelder-Mead
    //   has none.  Keywords are atLeast/atMost/equals, NOT min/max -- those
    //   collide with objective.sense.)
    // -----------------------------------------------------------------
    // Parsed by the SHARED grammar (ConstraintSpec.H) -- identical block,
    // identical refusals, shared with the sweep's feasibility map.
    constraints_ = parseConstraints(d, "OptimizationDriver");
    if (!constraints_.empty() && method_ == Method::NelderMead)
        throw std::runtime_error("OptimizationDriver: `constraints` require"
            " method 'sqp', 'mads' or 'bayesian' (Nelder-Mead is unconstrained; add a"
            " penalty term or switch to sqp / mads)");

    //  The noise-aware differences (fdMode auto) keep their state inside the
    //  SQP loop (noise levels, curvature bounds, the certificate); the
    //  interior-point back-end takes the fixed-step differences only.
    if (method_ == Method::InteriorPoint && fdAuto_)
        throw std::runtime_error("OptimizationDriver: `fdMode auto` is available"
            " under method 'sqp' only; method 'interiorPoint' takes `fdMode"
            " forward` or `fdMode central`");

    // -----------------------------------------------------------------
    //  report { file; }
    // -----------------------------------------------------------------
    if (d->found("report"))
    {
        auto rp = d->subDict("report");
        reportFile_ = rp->lookupWordOrDefault("file", "optimization_history.csv");
        records::refuseStandardsWrite("optimization", "file", reportFile_);
    }
}

void OptimizationDriver::addConstraint(const ConstraintSpec& c)
{
    if (method_ == Method::NelderMead)
        throw std::runtime_error("OptimizationDriver: the bound on '" + c.path
            + "' needs a method with constraints (sqp, interiorPoint, mads or"
              " bayesian); Nelder-Mead has none and would ignore it");
    constraints_.push_back(c);
}

void OptimizationDriver::setInitialX(const std::vector<scalar>& x0)
{
    if (x0.size() != vars_.size())
        throw std::runtime_error("OptimizationDriver::setInitialX: "
            + std::to_string(x0.size()) + " values for "
            + std::to_string(vars_.size()) + " variables");
    for (std::size_t i = 0; i < vars_.size(); ++i)
    {
        if (x0[i] < vars_[i].lo || x0[i] > vars_[i].hi)
            throw std::runtime_error("OptimizationDriver::setInitialX: value "
                + std::to_string(x0[i]) + " for '" + vars_[i].path
                + "' outside [" + std::to_string(vars_[i].lo) + ", "
                + std::to_string(vars_[i].hi) + "]");
        vars_[i].x0 = x0[i];
        vars_[i].hasX0 = true;
        vars_[i].x0Source = "warm start from the previous point";
    }
}

//  C435: complete every start that the outerDict did not state with the
//  case's own value, and say, per variable, which start is used and where it
//  came from; when both exist and differ, both are printed.
void OptimizationDriver::resolveStarts()
{
    for (auto& v : vars_)
    {
        if (v.isInt) continue;                 // enumerated: no start
        const bool channel = v.path.rfind("streams.", 0) == 0;
        if (channel)
        {
            if (!v.hasX0)
                throw std::runtime_error("OptimizationDriver: variable '"
                    + v.path + "' is a stream-state channel, which has no"
                    " value in the case's dictionaries to start from:"
                    " declare `initial` for it.");
            continue;
        }
        const scalar cv = flowsheetDict_->lookupScalarAtPath(v.path);
        std::ostringstream o; o << std::scientific << std::setprecision(6);
        if (!v.hasX0)
        {
            v.x0 = cv; v.hasX0 = true; v.x0Source = "case value";
            if (v.x0 < v.lo || v.x0 > v.hi)
                throw std::runtime_error("OptimizationDriver: variable '"
                    + v.path + "': the case's value (" + std::to_string(cv)
                    + ") is outside [min, max]; declare an `initial` inside"
                    " it or move the case value.");
        }
        else if (std::abs(cv - v.x0)
                 > 1e-12 * std::max(std::abs(cv), std::abs(v.x0)))
        {
            o << " (the case holds " << cv << ")";
            v.x0Source += o.str();
        }
    }
}

void OptimizationDriver::fixVariable(const std::string& path, scalar v)
{
    for (std::size_t i = 0; i < vars_.size(); ++i)
        if (vars_[i].path == path)
        {
            vars_.erase(vars_.begin() + static_cast<std::ptrdiff_t>(i));
            fixedVars_.emplace_back(path, v);
            return;
        }
    throw std::runtime_error("OptimizationDriver::fixVariable: no declared"
        " variable '" + path + "'");
}

int OptimizationDriver::run()
{
    if (!simulator_)
        throw std::runtime_error("OptimizationDriver: simulator not set");
    if (!flowsheetDict_)
        throw std::runtime_error("OptimizationDriver: flowsheetDict not set");

    //  MADS handles an integer variable natively (mesh floor of 1): no
    //  enumeration.  An integer with no `initial` starts at its lower bound.
    if (method_ == Method::Mads)
    {
        resolveStarts();
        return runMads();
    }
    //  The Bayesian method rounds an integer variable itself (announced).
    if (method_ == Method::Bayesian)
    {
        resolveStarts();
        return runBayesian();
    }
    //  C587 S-B4a: the relaxed column design owns its variables (the shares are the case's
    //  lists); an integer variable is the neighbourhood's (S-B4b), not built here.
    if (method_ == Method::ColumnRelaxation)
    {
        for (const auto& v : vars_)
            if (v.isInt)
                throw std::runtime_error("OptimizationDriver(columnRelaxation): variable '"
                    + v.path + "' is declared `integer`; the relaxed problem moves the reflux"
                    " and feed SHARES the case declares (`refluxReturn`, a feed's `stages`)"
                    " and the continuous variables, and the enumeration of the integer"
                    " neighbourhood is not built yet (C587 S-B4b).  Remove `integer`"
                    " variables.");
        resolveStarts();
        return runColumnRelaxation();
    }
    {
        const auto nInt = std::count_if(vars_.begin(), vars_.end(),
                                        [](const Var& v) { return v.isInt; });
        if (nInt > 1 || (nInt == 1 && !intSearch_.empty())) return runIntegerSearch();
        if (nInt == 1) return runIntegerEnumeration();
    }
    if (vars_.empty()) return runFixedPoint();
    resolveStarts();
    if (method_ == Method::InteriorPoint) return runInteriorPoint();
    return (method_ == Method::Sqp) ? runSqp() : runNelderMead();
}

std::unique_ptr<OptimizationDriver>
OptimizationDriver::makeInner(const std::string& path, long v) const
{
    return makeInner({{path, static_cast<scalar>(v)}});
}

std::unique_ptr<OptimizationDriver> OptimizationDriver::makeInner(
    const std::vector<std::pair<std::string, scalar>>& fixed) const
{
    auto drv = std::make_unique<OptimizationDriver>(outerDict_, methodIfOmitted_);
    drv->setSimulator(simulator_);
    drv->setFlowsheetDict(flowsheetDict_);
    if (postDict_) drv->setPostDict(postDict_);
    drv->constraints_ = constraints_;
    for (auto& cv : drv->vars_)
        for (const auto& pv : vars_)
            if (pv.path == cv.path) cv = pv;
    for (const auto& [fp, fv] : fixedVars_) drv->fixVariable(fp, fv);
    for (const auto& [fp, fv] : fixed) drv->fixVariable(fp, fv);
    drv->suppressResultJson();
    drv->setReportFile("integer_point_history.csv");
    return drv;
}

//  Every declared variable is fixed (an integer enumeration with no continuous
//  one): there is nothing to optimise and one state to judge.
int OptimizationDriver::runFixedPoint()
{
    const bool costNeedsPost = (objKind_ == Kind::Cost || objKind_ == Kind::CostTotal);
    if (costNeedsPost && !postDict_)
        throw std::runtime_error("OptimizationDriver: objective requires a"
            " post-processing chain, but the case has no system/postDict");
    auto clone = Dictionary::fromFile(flowsheetDict_->sourceName());
    StreamOverrides ov;
    for (const auto& [fp, fv] : fixedVars_)
        if (fp.rfind("streams.", 0) == 0)
             ov.set(StreamOverrides::fromDictPath(fp), fv);
        else clone->setScalarAtPath(fp, fv);

    ++ledger_.total;
    SimulationResult r;
    try
    {
        r = simulator_(clone, ov);
        if (const std::string why = simulationFailure(r); !why.empty())
        {
            noteFailedEvaluation(Fail::NotConverged, why, {});
            throw std::runtime_error("the simulation failed: " + why);
        }
        if (postDict_)
        {
            auto chain = PostProcessor::buildChain(postDict_);
            for (auto& pp : chain) PostProcessor::runOrThrow(*pp, r);
        }
    }
    catch (const std::exception& e)
    {
        if (ledger_.failed() == 0) noteFailedEvaluation(Fail::Threw, e.what(), {});
        throw;
    }
    checkReplayClosure(r);
    lastX_.clear();
    lastF_ = extractObjective(r, objKind_, objPath_, objTerms_);
    if (!std::isfinite(lastF_))
        throw std::runtime_error("OptimizationDriver: the objective '" + objPath_
            + "' is not finite at the fixed point");
    lastConverged_ = true;
    lastFeasible_  = true;
    std::cout << "  no free variable: one evaluation, objective "
              << std::scientific << std::setprecision(6) << lastF_ << "\n";
    for (const auto& c : constraints_)
    {
        const ConstraintEval e = evaluateConstraint(c, r, "fixed point");
        //  Absolute 1e-6 as the methods', relative for a large bound.
        const scalar scale = std::max({ std::abs(c.rhs), c.tol, 1.0e-12 });
        const bool ok = e.evaluated
                     && e.residual * scale <= 1.0e-6 * std::max(scalar(1.0), std::abs(c.rhs));
        lastFeasible_ = lastFeasible_ && ok;
        std::cout << "    " << c.path << "  ";
        if (e.evaluated) std::cout << e.value; else std::cout << "UNREADABLE";
        std::cout << "  " << c.opWord() << "  " << c.rhs << (ok ? "" : "   VIOLATED") << "\n";
    }
    setFinalResult(r);
    if (emitJson_) emitResultJson(std::cout, r);
    return lastFeasible_ ? 0 : 1;
}

int OptimizationDriver::runNelderMead()
{
    if (!simulator_)
        throw std::runtime_error("OptimizationDriver: simulator not set");
    if (!flowsheetDict_)
        throw std::runtime_error("OptimizationDriver: flowsheetDict not set");

    // A cost-kind objective REQUIRES the post chain; any case that SHIPS a
    // postDict gets it run too, so KPIs the chain publishes (economics.NPV,
    // economics.FCI, ...) are reachable as objective / constraint paths.
    const bool costNeedsPost = (objKind_ == Kind::Cost || objKind_ == Kind::CostTotal);
    if (costNeedsPost && !postDict_)
        throw std::runtime_error("OptimizationDriver: objective requires a"
            " post-processing chain, but the case has no system/postDict");
    const bool needPost = costNeedsPost || (postDict_ != nullptr);

    // -----------------------------------------------------------------
    //  Header + CSV
    // -----------------------------------------------------------------
    std::ofstream csv(reportFile_);
    if (!csv)
        throw std::runtime_error("OptimizationDriver: cannot open '"
            + reportFile_ + "' for writing");
    csv << "iter,move,fBest";
    for (const auto& v : vars_) csv << "," << v.path;
    csv << ",fWorst,simplexSize\n";

    std::cout << "\n=========================  Optimisation  ===========================\n"
              << "  method:        nelderMead\n"
              << "  variables:     " << vars_.size() << "\n";
    for (const auto& v : vars_)
        std::cout << "    " << v.path
                  << "   range [" << v.lo << ", " << v.hi << "]"
                  << "   initial " << v.x0
                  << "   start: " << v.x0Source << "\n";
    std::cout << "  objective:     ";
    switch (objKind_) {
        case Kind::Kpi:       std::cout << "kpi";       break;
        case Kind::Stream:    std::cout << "stream";    break;
        case Kind::Cost:      std::cout << "cost";      break;
        case Kind::CostTotal: std::cout << "costTotal"; break;
        case Kind::WeightedSum: std::cout << "weightedSum"; break;
    }
    std::cout << "  '" << objPath_ << "'   "
              << (objSense_ == Sense::Minimise ? "minimise" : "maximise") << "\n"
              << "  maxIter:       " << maxIter_
              << "   tolX " << tolX_ << "   tolF " << tolF_ << "\n"
              << "  history file:  " << reportFile_ << "\n"
              << "====================================================================\n";

    // -----------------------------------------------------------------
    //  Build the f: R^n -> R closure that Nelder-Mead will call.
    // -----------------------------------------------------------------
    std::ostringstream sink;

    auto evaluate = [&](const sVector& x) -> scalar {
        ++ledger_.total;

        // Clone fresh flowsheet from source so each evaluation is hermetic.
        auto clone = Dictionary::fromFile(flowsheetDict_->sourceName());
        StreamOverrides ov;
        for (const auto& [fp, fv] : fixedVars_)
            if (fp.rfind("streams.", 0) == 0)
                 ov.set(StreamOverrides::fromDictPath(fp), fv);
            else clone->setScalarAtPath(fp, fv);
        for (std::size_t i = 0; i < vars_.size(); ++i)
            if (vars_[i].path.rfind("streams.", 0) == 0)
                ov.set(StreamOverrides::fromDictPath(vars_[i].path), x[i]);
            else
                clone->setScalarAtPath(vars_[i].path, x[i]);

        // Silence inner simulator chatter -- ~200 evaluations would
        // otherwise flood the log.  We restore the buffer afterwards.
        auto* coutBuf = std::cout.rdbuf(sink.rdbuf());
        auto* cerrBuf = std::cerr.rdbuf(sink.rdbuf());

        //  A FAILED evaluation -- the simulator threw, the flowsheet did not
        //  converge, or the objective is not finite -- is +inf: the huge
        //  penalty pulls the simplex away (Nelder-Mead treats the vertex as
        //  "worst" and contracts/shrinks toward the better ones).  It is
        //  counted by cause and said with its point, never read as a value.
        scalar fval = std::numeric_limits<scalar>::infinity();
        Fail kind = Fail::None;
        std::string cause;
        try {
            auto result = simulator_(clone, ov);
            cause = simulationFailure(result);
            if (!cause.empty()) kind = Fail::NotConverged;
            else if (closureViolated(result, cause)) kind = Fail::Closure;
            else {
                if (needPost) {
                    auto chain = PostProcessor::buildChain(postDict_);
                    for (auto& pp : chain) PostProcessor::runOrThrow(*pp, result);
                }
                fval = extractObjective(result, objKind_, objPath_, objTerms_);
                if (!std::isfinite(fval)) {
                    kind  = Fail::NonFinite;
                    cause = "the objective '" + objPath_ + "' is not finite";
                }
                else if (objSense_ == Sense::Maximise)
                    fval = -fval;
            }
        }
        catch (const std::exception& e) {
            kind  = Fail::Threw;
            cause = std::string("the simulator threw: ") + e.what();
        }

        std::cout.rdbuf(coutBuf);
        std::cerr.rdbuf(cerrBuf);
        sink.str(""); sink.clear();
        if (kind != Fail::None) {
            fval = std::numeric_limits<scalar>::infinity();
            noteFailedEvaluation(kind, cause, x);
        }
        return fval;
    };

    // -----------------------------------------------------------------
    //  Pack bounds and initial point.
    // -----------------------------------------------------------------
    const std::size_t n = vars_.size();
    sVector x0(n), lo(n), hi(n);
    for (std::size_t i = 0; i < n; ++i) {
        x0[i] = vars_[i].x0;
        lo[i] = vars_[i].lo;
        hi[i] = vars_[i].hi;
    }

    solver::NMOptions opts;
    opts.maxIter           = maxIter_;
    opts.tolX              = tolX_;
    opts.tolF              = tolF_;
    opts.simplexInitFactor = simplexInit_;

    // Per-iteration callback -- writes to CSV and stdout.
    std::cout << "\n  iter   move      fBest         ";
    for (const auto& v : vars_) {
        // Use just the last segment of the path for a compact column.
        const auto dot = v.path.find_last_of('.');
        const std::string lbl = (dot == std::string::npos)
                                ? v.path : v.path.substr(dot + 1);
        std::cout << std::setw(12) << lbl << " ";
    }
    std::cout << "   simplex\n"
              << "  -----  --------  ------------  "
              << std::string(13 * n, '-')
              << "  --------\n";

    auto sensed = [&](scalar f) {
        return (objSense_ == Sense::Maximise) ? -f : f;
    };

    opts.onIter = [&](const solver::NMTrace& t) {
        std::cout << "  " << std::setw(4) << t.iteration
                  << "   " << std::left << std::setw(9) << t.move << std::right
                  << "  " << std::scientific << std::setprecision(5)
                  << std::setw(12) << sensed(t.fBest) << "  ";
        csv << t.iteration << "," << t.move << "," << sensed(t.fBest);
        for (std::size_t i = 0; i < t.xBest.size(); ++i) {
            std::cout << std::setw(12) << std::fixed << std::setprecision(4)
                      << t.xBest[i] << " ";
            csv << "," << t.xBest[i];
        }
        std::cout << std::scientific << std::setprecision(2)
                  << "  " << std::setw(8) << t.simplexSize << "\n";
        csv << "," << sensed(t.fWorst) << "," << t.simplexSize << "\n";
    };

    // -----------------------------------------------------------------
    //  Run!
    // -----------------------------------------------------------------
    auto R = solver::nelderMead(evaluate, x0, lo, hi, opts);

    //  A SMALL SIMPLEX IS NOT AN OPTIMUM (C1067).  The search clips every
    //  trial to the bounds, and a simplex whose vertices were clipped onto
    //  one face has no edge left across it: it shrinks there and meets tolX
    //  (ten temperatures from 395 K stopped at 0.5326 where ONE temperature
    //  gives 0.5465, "converged").  So the word is earned by a check the
    //  simplex cannot pass by collapsing: from the best point, one variable at
    //  a time, a step up and a step down of the initial simplex edge and of a
    //  tenth of it.  A step that improves the objective by more than tolF
    //  (the solver's own scale) restarts the search THERE with a fresh
    //  simplex; still improving after `maxRestarts`, the run is not converged.
    constexpr int maxRestarts = 20;
    int restarts = 0, checkEvaluations = 0;
    while (R.converged && std::isfinite(R.f))
    {
        const scalar gain = opts.tolF * std::max<scalar>(1.0, std::abs(R.f));
        sVector xBetter = R.x;
        scalar  fBetter = R.f;
        for (std::size_t i = 0; i < n; ++i)
        {
            const scalar edge = std::abs(R.x[i]) > 1.0e-12
                              ? opts.simplexInitFactor * std::abs(R.x[i]) : opts.absStep;
            for (const scalar h : { edge, -edge, 0.1 * edge, -0.1 * edge })
            {
                sVector x = R.x;
                x[i] = std::min(hi[i], std::max(lo[i], x[i] + h));
                if (x[i] == R.x[i]) continue;
                const scalar f = evaluate(x);
                ++checkEvaluations;
                if (f < fBetter) { fBetter = f; xBetter = x; }
            }
        }
        if (!(fBetter < R.f - gain)) break;
        if (restarts == maxRestarts)
        {
            R.x = xBetter;  R.f = fBetter;  R.converged = false;
            R.reason = "a single step along one variable still improves the objective"
                       " after " + std::to_string(maxRestarts) + " restarts";
            break;
        }
        ++restarts;
        std::cout << "  [restart " << restarts << "] the simplex shrank (" << R.reason
                  << ") at " << std::scientific << std::setprecision(6) << sensed(R.f)
                  << ", but one step along one variable gives " << sensed(fBetter)
                  << ": searched again from there with a fresh simplex\n";
        const auto again = solver::nelderMead(evaluate, xBetter, lo, hi, opts);
        const int  its = R.iterations + again.iterations;
        const int  evs = R.evaluations + again.evaluations;
        R = again;  R.iterations = its;  R.evaluations = evs;
    }

    csv.close();

    //  EVERY evaluation FAILED: there is no converged simulation to read an
    //  objective from, so no optimum exists to report (C186 (4)).  A simplex
    //  of +inf vertices still shrinks to tolX and the solver would call that
    //  "converged" -- which is the reviewer's reproduction, exactly.
    if (ledger_.failed() == ledger_.total || !std::isfinite(R.f))
        throw std::runtime_error("OptimizationDriver(nelderMead): every one of"
            " the " + std::to_string(ledger_.total) + " evaluation(s) FAILED ("
            + ledger_.byCause() + ") -- there is no converged simulation to"
            " read the objective from, so no optimum is reported.  Each"
            " failure is named above with its point.  Remedies: raise"
            " `recycleMaxIter` / loosen `recycleTol` in system/solverDict"
            " where the flowsheet's recycle stops at its cap, narrow the"
            " variable ranges to where the flowsheet converges, or fix the"
            " `initial` point.");

    // -----------------------------------------------------------------
    //  Final report
    // -----------------------------------------------------------------
    std::cout << "\n=========================  Optimum  =================================\n"
              << "  status:        " << (R.converged ? "converged" : "stopped")
              << "  (" << R.reason << ")\n"
              << "  iterations:    " << R.iterations
              << "   evaluations: " << R.evaluations << "\n";
    if (checkEvaluations > 0)
        std::cout << "  checked:       " << checkEvaluations << " more evaluation(s), one"
                     " variable at a time (steps of " << std::defaultfloat
                  << std::setprecision(3) << 100.0 * opts.simplexInitFactor << " % and "
                  << 10.0 * opts.simplexInitFactor << " %): "
                  << (R.converged ? "none improves the objective by more than tolF"
                                  : "one still improves the objective")
                  << (restarts > 0 ? "; restarts: " + std::to_string(restarts) : std::string())
                  << "\n";
    //  Failed evaluations by cause (C186 (4)): silent when none failed, so a
    //  run that never hit one prints as before.
    if (ledger_.failed() > 0)
        std::cout << "  failed evaluations: " << ledger_.failed() << " of "
                  << ledger_.total << "  (" << ledger_.byCause()
                  << ") -- each named above with its point; none entered"
                     " the objective\n";
    std::cout << "  best objective:" << std::scientific << std::setprecision(6)
              << "  " << sensed(R.f) << "\n"
              << "  best variables:\n";
    for (std::size_t i = 0; i < R.x.size(); ++i)
        std::cout << "    " << vars_[i].path << " = "
                  << std::fixed << std::setprecision(6) << R.x[i] << "\n";
    std::cout << "  history:       " << reportFile_
              << "\n=====================================================================\n";

    // -----------------------------------------------------------------
    //  Replay the simulator once at the optimum with full verbosity so
    //  the case ends with the converged final state on stdout.
    // -----------------------------------------------------------------
    std::cout << "\n[replaying simulator at optimum]\n";
    auto clone = Dictionary::fromFile(flowsheetDict_->sourceName());
    StreamOverrides ov;
    for (const auto& [fp, fv] : fixedVars_)
        if (fp.rfind("streams.", 0) == 0)
             ov.set(StreamOverrides::fromDictPath(fp), fv);
        else clone->setScalarAtPath(fp, fv);
    for (std::size_t i = 0; i < vars_.size(); ++i)
        if (vars_[i].path.rfind("streams.", 0) == 0)
            ov.set(StreamOverrides::fromDictPath(vars_[i].path), R.x[i]);
        else
            clone->setScalarAtPath(vars_[i].path, R.x[i]);
    auto finalResult = simulator_(clone, ov);
    if (const std::string why = simulationFailure(finalResult); !why.empty())
        throw std::runtime_error("OptimizationDriver(nelderMead): the replay"
            " at the optimum FAILED -- " + why + " -- although the evaluation"
            " at this point was accepted; the simulation is not reproducible"
            " here and no result is published");
    if (needPost) {
        auto chain = PostProcessor::buildChain(postDict_);
        for (auto& pp : chain) PostProcessor::runOrThrow(*pp, finalResult);
    }
    //  Publish the solution for programmatic consumers (the integer
    //  enumeration, paretoSweep): x in USER units, f in the USER sense.
    //  Nelder-Mead is unconstrained, so a converged simplex is feasible.
    lastX_         = R.x;
    lastF_         = sensed(R.f);
    lastConverged_ = R.converged;
    lastFeasible_  = true;
    checkReplayClosure(finalResult);
    checkReplayAnswer(finalResult, "nelderMead");
    setFinalResult(finalResult);          // expose for the reports{} chain
    if (emitJson_) emitResultJson(std::cout, finalResult);

    return R.converged ? 0 : 1;
}

// ===========================================================================
//  MADS back-end (C494): derivative-free, relaxable constraints by the
//  progressive barrier, integer variables native.  The algorithm, what was
//  read and every deviation are in solver/MADS.H.
// ===========================================================================
int OptimizationDriver::runMads()
{
    //  The host is set by main() AFTER the driver is built, so the pool's
    //  refusals are made here, at the run.
    if (madsPool_)
    {
        if (EvaluationPool::hostBinary() != "choupoSolve")
            throw std::runtime_error("OptimizationDriver: options.evaluationBlock /"
                " threads (the evaluation pool) are refused outside choupoSolve (host"
                " here: '" + (EvaluationPool::hostBinary().empty()
                                ? std::string("unset") : EvaluationPool::hostBinary())
                + "'): the time-integrated binaries write instants by default and have"
                  " no inventory of the files an evaluation opens yet");
        if (EvaluationPool::hostWritesInstants())
            throw std::runtime_error("OptimizationDriver: the evaluation pool with"
                " controlDict `solutionControl { write true; }` is refused: every"
                " evaluation would write the same instants");
    }

    //  Self-check gate (as the SQP's): two published problems, every run.  A
    //  throw aborts the run -- a loud merge-block, never a silent wrong answer.
    {
        const scalar err = solver::verifyMADS(0);
        std::cout << "  [self-check]  MADS: HS35 (smooth, constrained) and CB3"
                     " (non-smooth) vs their published optima, worst |df| = "
                  << std::scientific << std::setprecision(2) << err
                  << "   (gates passed, deterministic: two runs equal)\n";
    }

    const bool costNeedsPost = (objKind_ == Kind::Cost || objKind_ == Kind::CostTotal);
    if (costNeedsPost && !postDict_)
        throw std::runtime_error("OptimizationDriver: objective requires a"
            " post-processing chain, but the case has no system/postDict");
    const bool needPost = costNeedsPost || (postDict_ != nullptr);

    const std::size_t n = vars_.size();
    const std::size_t m = constraints_.size();

    std::ofstream csv(reportFile_);
    if (!csv)
        throw std::runtime_error("OptimizationDriver: cannot open '"
            + reportFile_ + "' for writing");
    csv << "iter,outcome,f,h,pollSize,meshSize,nPoll,evaluations";
    if (madsSearch_ >= 1) csv << ",nSearch,foundBy";
    if (madsSearch_ == 2) csv << ",searchInfo";
    for (const auto& v : vars_) csv << "," << v.path;
    csv << "\n";

    std::cout << "\n=========================  Optimisation (MADS)  ====================\n"
              << "  method:        mads  (mesh adaptive direct search, OrthoMADS-style\n"
              << "                       2n poll, progressive barrier; solver/MADS.H)\n"
              << "  variables:     " << n << "\n";
    for (const auto& v : vars_)
        std::cout << "    " << v.path
                  << "   range [" << v.lo << ", " << v.hi << "]"
                  << "   initial " << v.x0
                  << (v.isInt ? "   INTEGER (native: mesh floor 1, no enumeration)" : "")
                  << "   start: " << (v.x0Source.empty() ? "range lower bound" : v.x0Source)
                  << "\n";
    std::cout << "  objective:     '" << objPath_ << "'   "
              << (objSense_ == Sense::Minimise ? "minimise" : "maximise") << "\n"
              << "  constraints:   " << m << "  (relaxable, progressive barrier:"
                 " h = sum max(residual,0)^2, residual normalised by max(|rhs|,tol))\n";
    for (const auto& c : constraints_)
    {
        const char* op = (c.op == Constraint::Op::AtMost)  ? "<="
                       : (c.op == Constraint::Op::AtLeast) ? ">="
                                                           : "==";
        std::cout << "    " << c.path << "  " << op << "  "
                  << std::scientific << std::setprecision(6) << c.rhs << "\n";
    }
    std::cout << "  poll size:     Delta0 " << madsPoll0_ << " (fraction of each range),"
                 "  tau " << madsTau_ << ",  stop below tolX " << tolX_ << "\n"
              << "  mesh size:     delta = min(Delta, Delta^2);  search step: "
              << (madsSearch_ == 1 ? "speculative (one point further along the last"
                                     " dominating step, its own block before the poll)"
                     : madsSearch_ == 2 ? "quadratic (models of f and of each constraint on"
                                     " the cache, minimised on the mesh; the speculative point"
                                     " stands in when no model exists, said)"
                                   : "EMPTY")
              << "\n"
              << "  direction seed: " << madsSeed_
              << " (Halton index offset; same seed, same run)\n"
              << "  budget:        maxIter " << maxIter_ << ",  maxEvaluations "
              << madsMaxEval_ << "\n"
              << "  history file:  " << reportFile_ << "\n"
              << "====================================================================\n";

    auto sensed = [&](scalar f) {
        return (objSense_ == Sense::Maximise) ? -f : f;
    };

    std::ostringstream sink;
    std::string lastCause;

    //  THE EVALUATION BODY: one simulator pass at x, no accounting, no print
    //  to the parent's streams.  It is what a forked child runs (EvaluationPool
    //  sends the record back) and what the in-process path runs.  `unpublished`
    //  non-null: the closure guard's 'publishes none' note is the parent's to
    //  say once.
    auto body = [&](const sVector& x, bool* unpublished) -> EvalRecord
    {
        EvalRecord rec;
        auto clone = Dictionary::fromFile(flowsheetDict_->sourceName());
        StreamOverrides ov;
        for (const auto& [fp, fv] : fixedVars_)
            if (fp.rfind("streams.", 0) == 0)
                 ov.set(StreamOverrides::fromDictPath(fp), fv);
            else clone->setScalarAtPath(fp, fv);
        for (std::size_t i = 0; i < n; ++i)
            if (vars_[i].path.rfind("streams.", 0) == 0)
                ov.set(StreamOverrides::fromDictPath(vars_[i].path), x[i]);
            else
                clone->setScalarAtPath(vars_[i].path, x[i]);

        auto* coutBuf = std::cout.rdbuf(sink.rdbuf());
        auto* cerrBuf = std::cerr.rdbuf(sink.rdbuf());
        Fail kind = Fail::None;
        std::string cause;
        bool ok = false;
        try
        {
            auto result = simulator_(clone, ov);
            cause = simulationFailure(result);
            if (!cause.empty()) kind = Fail::NotConverged;
            else if (closureViolated(result, cause, unpublished)) kind = Fail::Closure;
            else
            {
                if (needPost)
                {
                    auto chain = PostProcessor::buildChain(postDict_);
                    for (auto& pp : chain) PostProcessor::runOrThrow(*pp, result);
                }
                const scalar f = extractObjective(result, objKind_, objPath_, objTerms_);
                rec.f = (objSense_ == Sense::Maximise) ? -f : f;
                ok = std::isfinite(rec.f);
                for (const auto& c : constraints_)
                {
                    const ConstraintEval ce = evaluateConstraint(c, result, "mads");
                    if (!ce.evaluated || !std::isfinite(ce.residual))
                    { ok = false; cause = "the constraint response '" + c.path
                                          + "' is not readable or not finite"; }
                    rec.c.push_back(ce.residual);
                }
                if (!ok)
                {
                    kind = Fail::NonFinite;
                    if (cause.empty())
                        cause = "the objective '" + objPath_ + "' is not finite";
                }
            }
        }
        catch (const std::exception& e)
        {
            kind  = Fail::Threw;
            cause = std::string("the simulator threw: ") + e.what();
        }
        std::cout.rdbuf(coutBuf);
        std::cerr.rdbuf(cerrBuf);
        sink.str(""); sink.clear();
        rec.ok       = (kind == Fail::None);
        rec.failKind = static_cast<int>(kind);
        rec.cause    = (kind == Fail::None) ? std::string() : cause;
        if (kind == Fail::Closure) rec.closureKey = closureKeyLast_;
        if (unpublished) rec.closureUnpublished = *unpublished;
        return rec;
    };

    //  Parent-side accounting of ONE record, always in list order.
    auto account = [&](const EvalRecord& rec, const sVector& x) -> solver::MADSResponse
    {
        ++ledger_.total;
        solver::MADSResponse out;
        out.f  = rec.f;
        out.c  = rec.c;
        out.ok = rec.ok;
        if (rec.closureUnpublished) sayClosureUnpublishedOnce();
        Fail kind = static_cast<Fail>(rec.failKind);
        if (rec.outcome == PoolOutcome::Crashed)  kind = Fail::Crashed;
        if (rec.outcome == PoolOutcome::TimedOut) kind = Fail::TimedOut;
        if (kind != Fail::None)
        {
            out.ok = false;
            if (kind == Fail::Closure) closureKeyLast_ = rec.closureKey;
            noteFailedEvaluation(kind, rec.cause, x);
        }
        return out;
    };

    //  In-process path (no pool key): exactly today's evaluator.
    auto evaluate = [&](const sVector& x) -> solver::MADSResponse
    {
        const EvalRecord rec = body(x, nullptr);
        return account(rec, x);
    };

    sVector x0(n), lo(n), hi(n);
    solver::MADSOptions opts;
    opts.isInt.assign(n, false);
    for (std::size_t i = 0; i < n; ++i)
    {
        x0[i] = vars_[i].x0;
        lo[i] = vars_[i].lo;
        hi[i] = vars_[i].hi;
        opts.isInt[i] = vars_[i].isInt;
    }
    opts.pollSize0 = madsPoll0_;
    opts.tau       = madsTau_;
    opts.epsStop   = tolX_;
    opts.maxIter   = maxIter_;
    opts.maxEval   = madsMaxEval_;
    opts.seed      = madsSeed_;
    if (madsSearch_ == 1) opts.search = solver::MADSOptions::Search::speculative;
    if (madsSearch_ == 2) opts.search = solver::MADSOptions::Search::quadratic;

    std::unique_ptr<EvaluationPool> pool;
    if (madsPool_)
    {
        opts.block = madsBlock_;
        //  A.6: threads absent -> min(block, 4, the project's rule) when the
        //  block is > 1, else 1; a declared count is capped by CHOUPO_THREADS
        //  inside workerThreads.  The child's cap is cap / threads, at least 1.
        const std::size_t machine = solver::workerThreads(0, 1024, "mads pool");
        std::size_t th;
        if (madsThreads_ > 0)
            th = solver::workerThreads(static_cast<std::size_t>(madsThreads_),
                                       static_cast<std::size_t>(madsThreads_), "mads pool");
        else if (madsBlock_ > 1)
            th = std::min<std::size_t>({static_cast<std::size_t>(madsBlock_), 4,
                    solver::workerThreads(0, static_cast<std::size_t>(madsBlock_), "mads pool")});
        else th = 1;
        EvaluationPool::Options po;
        po.threads         = th;
        po.childThreadCap  = std::max<std::size_t>(1, machine / th);
        po.cpuLimitSeconds = madsCpuLimit_;
        po.who             = "mads";
        pool = std::make_unique<EvaluationPool>(po);
        EvaluationPool::selfCheck();
        std::cerr << "[evaluation pool] mads: " << pool->describe() << ", block "
                  << madsBlock_ << ", per-child thread cap " << po.childThreadCap
                  << (madsCpuLimit_ > 0.0 ? ""
                        : "; no evaluationCpuLimit declared: an evaluation that never"
                          " ends blocks the run, as it does without the pool")
                  << "\n";
        std::cout << "  evaluation:    in the pool, block " << madsBlock_
                  << " (records classified in list order; the history is the same at"
                     " any thread count)\n";
        opts.evalBlock = [&](const std::vector<sVector>& xs)
        {
            std::vector<solver::MADSResponse> out;
            const auto recs = pool->run(xs, [&](const sVector& x)
            {
                bool unpublished = false;
                return body(x, &unpublished);
            });
            if (pool->forks()) EvaluationPool::noteRemotePasses(xs.size());
            for (std::size_t k = 0; k < xs.size(); ++k)
                out.push_back(account(recs[k], xs[k]));
            return out;
        };
    }

    std::cout << "\n  iter  outcome        Delta    delta   poll cached   evals"
                 "   best f         h(best)     h(inf.inc.)   hMax\n"
              << "  ----  ------------  -------  -------  ----  ------  ------"
                 "  -------------  ----------  ------------  ----------\n";
    opts.onIter = [&](const solver::MADSTrace& t) {
        //  Pooled run: the evaluations ran in children (or serially), so the
        //  alignment flag the in-process simulator leaves on cout is not
        //  there to rely on; pin the one that run shows (no-key output unchanged).
        if (madsPool_) std::cout << std::left;
        std::cout << "  " << std::setw(4) << t.iteration << "  " << std::left
                  << std::setw(12) << t.outcome << std::right << std::scientific
                  << std::setprecision(1) << "  " << std::setw(7) << t.pollSize
                  << "  " << std::setw(7) << t.meshSize
                  << "  " << std::setw(4) << t.nPoll
                  << "  " << std::setw(6) << t.nCached
                  << "  " << std::setw(6) << t.evaluations
                  << "  " << std::setprecision(6) << std::setw(13) << sensed(t.f)
                  << std::setprecision(2) << "  " << std::setw(10) << t.h
                  << "  " << std::setw(12) << t.hInfeas
                  << "  " << std::setw(10) << t.hMax;
        if (madsSearch_ >= 1)
            std::cout << "  " << (t.foundBy.empty() ? "-" : "found by " + t.foundBy)
                      << (t.nSearch ? "  (search point simulated)" : "");
        std::cout << "\n";
        if (madsSearch_ == 2 && !t.searchInfo.empty())
            std::cout << "        search: " << t.searchInfo << "\n";
        csv << t.iteration << "," << t.outcome << "," << sensed(t.f) << ","
            << t.h << "," << t.pollSize << "," << t.meshSize << ","
            << t.nPoll << "," << t.evaluations;
        if (madsSearch_ >= 1) csv << "," << t.nSearch << "," << t.foundBy;
        if (madsSearch_ == 2)
        {
            std::string q = t.searchInfo;
            for (char& ch : q) if (ch == ',' || ch == '\n') ch = ';';
            csv << "," << q;
        }
        for (scalar xv : t.x) csv << "," << xv;
        csv << "\n";
    };

    const solver::MADSResult R = solver::mads(evaluate, x0, lo, hi, opts);
    csv.close();

    if (!R.found)
        throw std::runtime_error("OptimizationDriver(mads): every one of the "
            + std::to_string(ledger_.total) + " evaluation(s) FAILED ("
            + ledger_.byCause() + ") -- there is no converged simulation to"
            " read the objective from, so no optimum is reported.  Each"
            " failure is named above with its point.  Remedies: narrow the"
            " variable ranges to where the flowsheet converges, or fix the"
            " `initial` point.");

    //  Replay at the best point with full output; read the constraints there.
    auto clone = Dictionary::fromFile(flowsheetDict_->sourceName());
    StreamOverrides ov;
    for (const auto& [fp, fv] : fixedVars_)
        if (fp.rfind("streams.", 0) == 0)
             ov.set(StreamOverrides::fromDictPath(fp), fv);
        else clone->setScalarAtPath(fp, fv);
    for (std::size_t i = 0; i < n; ++i)
        if (vars_[i].path.rfind("streams.", 0) == 0)
            ov.set(StreamOverrides::fromDictPath(vars_[i].path), R.x[i]);
        else
            clone->setScalarAtPath(vars_[i].path, R.x[i]);

    std::cout << "\n=========================  Optimum (MADS)  ==========================\n"
              << "  status:        " << (R.converged ? "converged" : "stopped")
              << "  (" << R.reason << ")\n"
              << "  iterations:    " << R.iterations
              << "   simulations: " << R.evaluations
              << "   cache hits (not re-simulated): " << R.cacheHits << "\n"
              << (madsSearch_ >= 1
                    ? std::string("  search step:   ") + (madsSearch_ == 2 ? "quadratic; " : "speculative; ")
                      + std::to_string(R.searchTried)
                      + " point(s) simulated, " + std::to_string(R.searchWins)
                      + " iteration(s) improved by the search (the poll skipped)\n"
                    : std::string())
              << (madsSearch_ == 2
                    ? "  search models: LS " + std::to_string(R.modelsLS)
                      + ", MFN " + std::to_string(R.modelsMFN)
                      + ", no usable model " + std::to_string(R.modelsNone)
                      + " centre(s); speculative fallback " + std::to_string(R.searchFallbacks)
                      + " iteration(s)\n"
                    : std::string())
              << "  final poll size Delta: " << std::scientific
              << std::setprecision(2) << R.pollSize << "\n";
    if (ledger_.failed() > 0)
        std::cout << "  failed evaluations: " << ledger_.failed() << " of "
                  << ledger_.total << "  (" << ledger_.byCause()
                  << ") -- each named above with its point; none entered"
                     " the objective\n";
    if (!R.feasible)
        std::cout << "  NO FEASIBLE POINT FOUND: the best INFEASIBLE incumbent is"
                     " reported (h = " << R.h << ").\n";
    std::cout << "  best objective:" << std::scientific << std::setprecision(6)
              << "  " << sensed(R.f) << "   ("
              << (R.feasible ? "feasible" : "INFEASIBLE") << ")\n"
              << "  best variables:\n";
    for (std::size_t i = 0; i < R.x.size(); ++i)
        std::cout << "    " << vars_[i].path << " = "
                  << std::fixed << std::setprecision(vars_[i].isInt ? 0 : 6)
                  << R.x[i] << (vars_[i].isInt ? "  (integer)" : "") << "\n";
    std::cout << "  history:       " << reportFile_ << "\n";

    std::cout << "\n[replaying simulator at optimum]\n";
    auto finalResult = simulator_(clone, ov);
    if (const std::string why = simulationFailure(finalResult); !why.empty())
        throw std::runtime_error("OptimizationDriver(mads): the replay at the"
            " optimum FAILED -- " + why + " -- although the evaluation at"
            " this point was accepted; the simulation is not reproducible"
            " here and no result is published");
    if (needPost)
    {
        auto chain = PostProcessor::buildChain(postDict_);
        for (auto& pp : chain) PostProcessor::runOrThrow(*pp, finalResult);
    }

    //  Active constraints at the end: within 0.1 % of the bound (normalised).
    if (m > 0)
    {
        std::cout << "\n  constraints at the optimum (active = within 1e-3 of"
                     " its bound, normalised):\n";
        for (const auto& c : constraints_)
        {
            const ConstraintEval ce = evaluateConstraint(c, finalResult, "mads");
            const char* op = (c.op == Constraint::Op::AtMost)  ? "<="
                           : (c.op == Constraint::Op::AtLeast) ? ">="
                                                               : "==";
            const bool active = ce.evaluated && ce.residual <= 0.0
                                && ce.residual >= -1.0e-3;
            std::cout << "    " << c.path << "  value " << std::scientific
                      << std::setprecision(6) << ce.value << "  " << op << "  "
                      << c.rhs << "   residual " << std::setprecision(2)
                      << ce.residual << "   "
                      << (!ce.evaluated ? "UNREADABLE"
                          : ce.residual > 0.0 ? "VIOLATED"
                          : active ? "ACTIVE" : "inactive") << "\n";
        }
    }

    lastX_         = R.x;
    lastF_         = sensed(R.f);
    lastConverged_ = R.converged;
    lastFeasible_  = R.feasible;
    checkReplayClosure(finalResult);
    checkReplayAnswer(finalResult, "mads");
    setFinalResult(finalResult);
    if (emitJson_) emitResultJson(std::cout, finalResult);

    return (R.converged && R.feasible) ? 0 : 1;
}

// ===========================================================================
//  SQP back-end (constrained optimisation; hand-rolled line-search SQP).
// ===========================================================================
// ---------------------------------------------------------------------------
//  ONE simulator pass -> objective + all constraints in the SQP sign
//  convention (h == 0 tol-scaled, g <= 0), with the inner chatter silenced
//  and the closure guard on the run.  Takes SCALED x (x = xs * s).  Shared by
//  the two gradient-based back-ends (sqp, interiorPoint): one evaluator, one
//  set of refusals.
// ---------------------------------------------------------------------------
EvalRecord OptimizationDriver::responsesBody(
    const sVector& xs, const sVector& s,
    const std::vector<std::size_t>& eqIdx,
    const std::vector<std::size_t>& ineqIdx,
    bool needPost)
{
    const std::size_t n = vars_.size();
    const std::size_t nEq = eqIdx.size(), nIneq = ineqIdx.size();
    std::ostringstream sink;
    EvalRecord rec;
    rec.c.assign(nEq + nIneq, 0.0);

    auto clone = Dictionary::fromFile(flowsheetDict_->sourceName());
    StreamOverrides ov;
    for (const auto& [fp, fv] : fixedVars_)
        if (fp.rfind("streams.", 0) == 0)
             ov.set(StreamOverrides::fromDictPath(fp), fv);
        else clone->setScalarAtPath(fp, fv);
    for (std::size_t i = 0; i < n; ++i)
    {
        const scalar xUser = xs[i] * s[i];
        if (vars_[i].path.rfind("streams.", 0) == 0)
            ov.set(StreamOverrides::fromDictPath(vars_[i].path), xUser);
        else
            clone->setScalarAtPath(vars_[i].path, xUser);
    }

    //  `ok = false` on EVERY failure -- the simulator threw, the
    //  flowsheet did not converge, a response is not finite -- and the
    //  SQP treats it as C178 built (one-sided difference, line-search
    //  rejection, a named stop).  Counted by cause, said with the point
    //  (by responsesAccount, in the parent).
    auto* coutBuf = std::cout.rdbuf(sink.rdbuf());
    auto* cerrBuf = std::cerr.rdbuf(sink.rdbuf());
    Fail kind = Fail::None;
    std::string cause;
    bool unpublished = false;
    try
    {
        auto result = simulator_(clone, ov);
        cause = simulationFailure(result);
        if (!cause.empty()) kind = Fail::NotConverged;
        else if (closureViolated(result, cause, &unpublished)) kind = Fail::Closure;
        else
        {
            if (needPost)
            {
                auto chain = PostProcessor::buildChain(postDict_);
                for (auto& pp : chain) PostProcessor::runOrThrow(*pp, result);
            }
            scalar f = extractObjective(result, objKind_, objPath_, objTerms_);
            // SQP always MINIMISES; flip for a maximise objective.
            rec.f = (objSense_ == Sense::Maximise) ? -f : f;

            for (std::size_t e = 0; e < nEq; ++e)
            {
                const auto& c = constraints_[eqIdx[e]];
                const scalar resp = extractResponse(result, c.path, "constraint");
                rec.c[e] = (resp - c.rhs) / c.tol;     // tol-scaled equality
            }
            for (std::size_t q = 0; q < nIneq; ++q)
            {
                const auto& c = constraints_[ineqIdx[q]];
                const scalar resp = extractResponse(result, c.path, "constraint");
                rec.c[nEq + q] = (c.op == Constraint::Op::AtMost) ? (resp - c.rhs)
                                                                  : (c.rhs - resp);
            }
            bool fin = std::isfinite(rec.f);
            for (scalar v : rec.c) fin = fin && std::isfinite(v);
            if (!fin)
            {
                kind  = Fail::NonFinite;
                cause = "the objective '" + objPath_ + "' or a constraint"
                        " response is not finite";
            }
        }
    }
    catch (const std::exception& e)
    {
        kind  = Fail::Threw;
        cause = std::string("the simulator threw: ") + e.what();
    }
    std::cout.rdbuf(coutBuf);
    std::cerr.rdbuf(cerrBuf);
    rec.ok       = (kind == Fail::None);
    rec.failKind = static_cast<int>(kind);
    rec.cause    = (kind == Fail::None) ? std::string() : cause;
    if (kind == Fail::Closure) rec.closureKey = closureKeyLast_;
    rec.closureUnpublished = unpublished;
    return rec;
}

solver::SQPResponse OptimizationDriver::responsesAccount(
    const EvalRecord& rec, const sVector& xs, const sVector& s,
    std::size_t nEq, std::size_t nIneq, std::string& lastCause)
{
    ++ledger_.total;
    solver::SQPResponse out;
    out.h.assign(nEq, 0.0);
    out.g.assign(nIneq, 0.0);
    out.f = rec.f;
    for (std::size_t e = 0; e < nEq && e < rec.c.size(); ++e) out.h[e] = rec.c[e];
    for (std::size_t q = 0; q < nIneq && nEq + q < rec.c.size(); ++q)
        out.g[q] = rec.c[nEq + q];
    out.ok = rec.ok;
    if (rec.closureUnpublished) sayClosureUnpublishedOnce();
    Fail kind = static_cast<Fail>(rec.failKind);
    if (rec.outcome == PoolOutcome::Crashed)  kind = Fail::Crashed;
    if (rec.outcome == PoolOutcome::TimedOut) kind = Fail::TimedOut;
    if (kind != Fail::None)
    {
        out.ok = false;
        lastCause = rec.cause;
        if (kind == Fail::Closure) closureKeyLast_ = rec.closureKey;
        std::vector<scalar> xUser(xs.size());
        for (std::size_t i = 0; i < xs.size(); ++i) xUser[i] = xs[i] * s[i];
        noteFailedEvaluation(kind, rec.cause, xUser);
    }
    return out;
}

solver::SQPResponse OptimizationDriver::evaluateResponses(
    const sVector& xs, const sVector& s,
    const std::vector<std::size_t>& eqIdx,
    const std::vector<std::size_t>& ineqIdx,
    bool needPost, std::string& lastCause)
{
    const EvalRecord rec = responsesBody(xs, s, eqIdx, ineqIdx, needPost);
    return responsesAccount(rec, xs, s, eqIdx.size(), ineqIdx.size(), lastCause);
}

std::vector<solver::SQPResponse> OptimizationDriver::evaluateResponsesPooled(
    EvaluationPool& pool, const std::vector<sVector>& xss, const sVector& s,
    const std::vector<std::size_t>& eqIdx, const std::vector<std::size_t>& ineqIdx,
    bool needPost, std::string& lastCause)
{
    std::vector<solver::SQPResponse> out;
    if (xss.empty()) return out;
    const auto recs = pool.run(xss, [&](const sVector& x)
                               { return responsesBody(x, s, eqIdx, ineqIdx, needPost); });
    if (pool.forks()) EvaluationPool::noteRemotePasses(xss.size());
    noteChildThreads(recs);
    //  The in-process simulator leaves `std::left` on std::cout (the tables of
    //  the run print left-aligned after it); a child's pass does not reach this
    //  process, so the flag the run shows is pinned here, as the MADS table's.
    std::cout << std::left;
    for (std::size_t k = 0; k < xss.size(); ++k)
        out.push_back(responsesAccount(recs[k], xss[k], s, eqIdx.size(), ineqIdx.size(),
                                       lastCause));
    return out;
}

void OptimizationDriver::noteChildThreads(const std::vector<EvalRecord>& recs)
{
    for (const auto& r : recs)
        childJacobianThreadsMax_ = std::max(childJacobianThreadsMax_, r.jacobianThreads);
}

std::unique_ptr<EvaluationPool> OptimizationDriver::makeOuterPool(const std::string& who,
                                                                   std::size_t naturalBlock)
{
    if (EvaluationPool::hostBinary() != "choupoSolve")
        throw std::runtime_error("OptimizationDriver: options.evaluationBlock /"
            " threads (the evaluation pool) are refused outside choupoSolve (host"
            " here: '" + (EvaluationPool::hostBinary().empty()
                            ? std::string("unset") : EvaluationPool::hostBinary())
            + "'): the time-integrated binaries write instants by default and have"
              " no inventory of the files an evaluation opens yet");
    if (EvaluationPool::hostWritesInstants())
        throw std::runtime_error("OptimizationDriver: the evaluation pool with"
            " controlDict `solutionControl { write true; }` is refused: every"
            " evaluation would write the same instants");
    naturalBlock = std::max<std::size_t>(1, naturalBlock);
    const std::size_t machine = solver::workerThreads(0, 1024, who);
    std::size_t th;
    if (madsThreads_ > 0)
        th = solver::workerThreads(static_cast<std::size_t>(madsThreads_),
                                   static_cast<std::size_t>(madsThreads_), who);
    else if (madsBlock_ > 1 || naturalBlock > 1)
        th = std::min<std::size_t>({std::max<std::size_t>(naturalBlock,
                                        static_cast<std::size_t>(madsBlock_)), 4,
                solver::workerThreads(0, naturalBlock, who)});
    else th = 1;
    EvaluationPool::Options po;
    po.threads         = th;
    po.childThreadCap  = std::max<std::size_t>(1, machine / th);
    po.cpuLimitSeconds = madsCpuLimit_;
    po.who             = who;
    poolChildCap_      = po.childThreadCap;
    auto pool = std::make_unique<EvaluationPool>(po);
    EvaluationPool::selfCheck();
    std::cerr << "[evaluation pool] " << who << ": " << pool->describe()
              << ", per-child thread cap " << po.childThreadCap
              << (madsCpuLimit_ > 0.0 ? ""
                    : "; no evaluationCpuLimit declared: an evaluation that never"
                      " ends blocks the run, as it does without the pool")
              << "\n";
    return pool;
}

int OptimizationDriver::runSqp()
{
    // -----------------------------------------------------------------
    //  Silent self-check gate (mirrors PitzerHMW::verify / IF97::verify):
    //  before trusting the SQP on a real case, prove the inner convex-QP
    //  active-set solver and the SQP loop itself still reproduce the
    //  hand-worked QP and the Hock-Schittkowski analytic optima.  A throw
    //  here aborts the run (no result block) -- a LOUD merge-block, never a
    //  silent wrong answer.
    // -----------------------------------------------------------------
    {
        const scalar qpErr  = solver::verifyActiveSetQP(0);
        const scalar nlpErr = solver::verifySQP(0);
        std::cout << "  [self-check]  activeSetQP maxErr = "
                  << std::scientific << std::setprecision(2) << qpErr
                  << "   HS35/HS21/HS71 worst |df| = " << nlpErr
                  << "   (gates passed)\n";
        if (fdAuto_)
            std::cout << "  [self-check]  fdMode auto: HS35/HS21/HS71 clean and with 1e-7"
                         " noise, worst |df| = " << solver::verifySQPAdaptive(0)
                      << "   (gates passed)\n";
    }

    // A cost-kind objective REQUIRES the post chain; any case that SHIPS a
    // postDict gets it run too, so KPIs the chain publishes (economics.NPV,
    // economics.FCI, ...) are reachable as objective / constraint paths.
    const bool costNeedsPost = (objKind_ == Kind::Cost || objKind_ == Kind::CostTotal);
    if (costNeedsPost && !postDict_)
        throw std::runtime_error("OptimizationDriver: objective requires a"
            " post-processing chain, but the case has no system/postDict");
    const bool needPost = costNeedsPost || (postDict_ != nullptr);

    const std::size_t n = vars_.size();

    // Partition constraints into equalities (h) and inequalities (g).
    // We map every constraint onto the SQP sign convention:
    //   atMost  rhs :  g = resp - rhs           <= 0
    //   atLeast rhs :  g = rhs  - resp          <= 0
    //   equals  rhs :  h = (resp - rhs) / tol   == 0   (tol-scaled)
    std::vector<std::size_t> eqIdx, ineqIdx;
    for (std::size_t k = 0; k < constraints_.size(); ++k)
    {
        if (constraints_[k].op == Constraint::Op::Equals) eqIdx.push_back(k);
        else                                              ineqIdx.push_back(k);
    }
    const std::size_t nEq   = eqIdx.size();
    const std::size_t nIneq = ineqIdx.size();

    // ----------------------------------------------------------------------
    //  Header.
    // ----------------------------------------------------------------------
    std::ofstream csv(reportFile_);
    if (!csv)
        throw std::runtime_error("OptimizationDriver: cannot open '"
            + reportFile_ + "' for writing");
    csv << "iter,f";
    for (const auto& v : vars_) csv << "," << v.path;
    for (const auto& c : constraints_) csv << ",g[" << c.path << "]";
    csv << ",kktStat,kktFeasEq,kktFeasIneq,kktCompl,mu,alpha\n";

    std::cout << "\n=========================  Optimisation (SQP)  =====================\n"
              << "  method:        sqp  (line-search, "
              << (dfpUpdate_ ? "damped-DFP" : "damped-BFGS") << ", L1 merit,\n"
              << "                       active-set convex QP -- N&W Ch.18 / 16.5)\n"
              << "  variables:     " << n << "\n";
    for (const auto& v : vars_)
        std::cout << "    " << v.path
                  << "   range [" << v.lo << ", " << v.hi << "]"
                  << "   initial " << v.x0
                  << "   start: " << v.x0Source << "\n";
    std::cout << "  objective:     '" << objPath_ << "'   "
              << (objSense_ == Sense::Minimise ? "minimise" : "maximise") << "\n"
              << "  constraints:   " << constraints_.size()
              << "  (" << nEq << " equality, " << nIneq << " inequality)\n";
    for (const auto& c : constraints_)
    {
        const char* op = (c.op == Constraint::Op::AtMost)  ? "<="
                       : (c.op == Constraint::Op::AtLeast) ? ">="
                                                           : "==";
        std::cout << "    " << c.path << "  " << op << "  "
                  << std::scientific << std::setprecision(6) << c.rhs << "\n";
    }
    if (fdAuto_)
        std::cout << "  fd gradients:  AUTO -- the step of each variable from the response's"
                     " own noise and curvature (noise: ECnoise, More & Wild 2011 as used by"
                     " Shi et al. 2021, with a second stencil of our own; steps: Shi et al."
                     " eq. 2.13/2.14), forward or central per variable, fitted to the box"
                     " at every evaluation (no evaluation leaves it); each step is printed"
                     " with its reason; a verdict of CONVERGED needs the gradient"
                     " re-estimated at the point with its error bar below the tolerance"
                     " (the tolerance is scaled by the size of the gradient terms);"
                     " multipliers carry error bars (2 sd, first order)\n";
    else
        std::cout << "  fd gradients:  " << (fdCentral_ ? "central (2n/iter)"
                                                        : "forward (n+1/iter)")
                  << "   step " << fdStep_ << "\n";
    std::cout << "  maxIter:       " << maxIter_ << "\n"
              << "  history file:  " << reportFile_ << "\n"
              << "====================================================================\n";

    // ----------------------------------------------------------------------
    //  Variable scaling (numerical honesty -- ANNOUNCED).  Design variables
    //  can span orders of magnitude (feed pressure ~1e6 Pa vs a module count
    //  ~5).  An unscaled QP is ill-conditioned: the FD step on the large
    //  variable is huge relative to the small one and the active constraint
    //  gradients collapse toward dependence (a spurious LICQ failure).  We
    //  solve the SQP in SCALED coordinates  xs = x / s  with s the typical
    //  magnitude, and unscale at the simulator boundary.  This is a visible
    //  aid, not a hidden crutch: the scale factors are printed.
    // ----------------------------------------------------------------------
    sVector s(n);
    for (std::size_t i = 0; i < n; ++i)
    {
        s[i] = std::max(std::abs(vars_[i].x0),
                        0.25 * std::abs(vars_[i].hi - vars_[i].lo));
        if (!(s[i] > 0.0)) s[i] = 1.0;
    }
    std::cout << "  variable scaling (xs = x / s):\n";
    for (std::size_t i = 0; i < n; ++i)
        std::cout << "    " << vars_[i].path << "   s = "
                  << std::scientific << std::setprecision(3) << s[i] << "\n";

    // ----------------------------------------------------------------------
    //  The response evaluator: ONE simulator pass -> objective + all
    //  constraints, with the inner chatter silenced.  Takes SCALED x.
    // ----------------------------------------------------------------------
    std::string lastCause;     // of the most recent failed evaluation

    //  C587 S-A5: with `evaluationBlock` / `threads` EVERY simulation of the
    //  run is a forked child's -- the base point, the noise probe, the line
    //  search and the finite-difference points (one block per gradient).
    std::unique_ptr<EvaluationPool> pool;
    if (madsPool_) pool = makeOuterPool("sqp", fdCentral_ ? 2 * n : n);

    auto evaluateAll = [&](const sVector& xs) -> solver::SQPResponse
    {
        if (pool)
            return evaluateResponsesPooled(*pool, {xs}, s, eqIdx, ineqIdx, needPost,
                                           lastCause)[0];
        return evaluateResponses(xs, s, eqIdx, ineqIdx, needPost, lastCause);
    };

    // The constraint VALUE in user terms (for the trace; un-flips equality
    // scaling so the student sees the physical residual).
    auto userConstraintValue = [&](const solver::SQPResponse& r, std::size_t k)
        -> scalar
    {
        for (std::size_t e = 0; e < nEq; ++e)
            if (eqIdx[e] == k) return r.h[e] * constraints_[k].tol + constraints_[k].rhs;
        for (std::size_t q = 0; q < nIneq; ++q)
            if (ineqIdx[q] == k)
                return (constraints_[k].op == Constraint::Op::AtMost)
                       ? r.g[q] + constraints_[k].rhs
                       : constraints_[k].rhs - r.g[q];
        return 0.0;
    };

    // ----------------------------------------------------------------------
    //  Pack the start IN SCALED COORDINATES (xs = x / s).  typX = 1 because
    //  the scaled variables are already O(1).
    // ----------------------------------------------------------------------
    sVector x0(n), lo(n), hi(n), typX(n, 1.0);
    for (std::size_t i = 0; i < n; ++i)
    {
        x0[i] = vars_[i].x0 / s[i];
        lo[i] = vars_[i].lo / s[i];
        hi[i] = vars_[i].hi / s[i];
    }

    // ----------------------------------------------------------------------
    //  Sim-noise-floor probe (the skeptic's mandated diagnostic).  Evaluate
    //  F(x0) TWICE; if the FD perturbation h*|gradF| is not safely above the
    //  repeatability |dF|, the gradients are noise and SQP cannot be trusted.
    // ----------------------------------------------------------------------
    auto r0a = evaluateAll(x0);
    auto r0b = evaluateAll(x0);
    const scalar repeat = std::abs(r0a.f - r0b.f);
    std::cout << "  [noise-floor probe]  F(x0) evaluated twice:  |dF| = "
              << std::scientific << std::setprecision(3) << repeat
              << "   (the FD gradient step must clear this)\n";
    if (!r0a.ok || !r0b.ok)
        throw std::runtime_error("OptimizationDriver(sqp): the model could not"
            " be evaluated at the initial point (" + lastCause + ") -- SQP v1"
            " refuses to guess a feasible start; fix `initial` in the"
            " variables block, or raise `recycleMaxIter` / loosen"
            " `recycleTol` in system/solverDict where the flowsheet's recycle"
            " stops at its cap.");
    {
        // Honest infeasible-start report (does NOT abort -- SQP can recover
        // for inequalities; equalities are driven to feasibility too).
        scalar worstIneq = 0.0, worstEq = 0.0;
        for (scalar gv : r0a.g) worstIneq = std::max(worstIneq, gv);
        for (scalar hv : r0a.h) worstEq   = std::max(worstEq, std::abs(hv));
        if (worstIneq > 1.0e-6 || worstEq > 1.0e-6)
            std::cout << "  [start feasibility]  INFEASIBLE start:"
                      << "  max g+ = " << worstIneq
                      << "   max|h| = " << worstEq
                      << "   (SQP will drive toward the feasible region)\n";
        else
            std::cout << "  [start feasibility]  feasible start.\n";
    }

    // ----------------------------------------------------------------------
    //  Glass-box per-iteration trace.
    // ----------------------------------------------------------------------
    auto sensed = [&](scalar f) { return (objSense_ == Sense::Maximise) ? -f : f; };

    if (dfpUpdate_)
        std::cout << "\n  [hessian update]  DFP (Davidon-Fletcher-Powell; `hessianUpdate dfp;`):"
                     " the Lagrangian Hessian B is\n"
                     "      updated by DFP in its direct form on B, with the same Powell"
                     " damping (theta) and skip\n"
                     "      rule as the default BFGS.  Theory Guide sec:sqp-dfp-bfgs.\n";
    std::cout << "\n  iter        f         ||gradL||   max|h|     maxg+     "
                 "alpha    theta   mu        active-set / shadow prices"
              << (dfpUpdate_ ? "   [B update: DFP]" : "") << "\n"
              << "  ----  ------------  ---------  ---------  ---------  "
                 "-------  ------  --------  --------------------------------\n";

    solver::SQPOptions o;
    o.maxIter = maxIter_;
    o.fdStep  = fdStep_;
    o.central = fdCentral_;
    o.adaptiveFd = fdAuto_;
    o.dfpUpdate  = dfpUpdate_;
    o.typX    = typX;
    o.tolFeasEq = 1.0e-6;     // equality residual is tol-scaled in the evaluator

    //  The solver's equality is (resp - rhs)/tol: its multiplier over tol is the
    //  one of resp = rhs, in the units of the inequalities' (a shadow price must
    //  not depend on a numerical scale).
    auto userLam = [&](scalar lam, std::size_t e)
    { return lam / constraints_[eqIdx[e]].tol; };
    auto userSig = [&](sVector sig)
    {
        for (std::size_t e = 0; e < sig.size() && e < nEq; ++e)
            sig[e] /= constraints_[eqIdx[e]].tol;
        return sig;
    };

    //  C496: a multiplier with the error bar the gradient noise gives it
    //  (fdMode auto only); "not resolved" when the bar exceeds the value.
    auto lambdaBar = [](scalar lam, const sVector& sig, std::size_t i,
                        bool active = true, bool certified = true) -> std::string
    {
        if (i >= sig.size()) return "";
        std::ostringstream os;
        if (!active)
            return " (inactive: exactly 0, no error bar)";
        //  C496 review 2, M3: a bar on a run that is not certified is not printed -- it
        //  omits the displacement of x*, which is the dominant error of an iterate that
        //  stopped before it reached the (noisy) optimum.
        if (!certified)
            return " (bar unavailable: run not certified)";
        if (!std::isfinite(sig[i]))
            return " (error bar unavailable)";
        os << std::scientific << std::setprecision(1);
        if (sig[i] > std::abs(lam)) os << " (+-" << sig[i] << ": NOT RESOLVED)";
        else                        os << " (+-" << sig[i] << ")";
        return os.str();
    };

    o.onIter = [&](const solver::SQPTrace& t)
    {
        std::cout << "  " << std::setw(4) << t.iteration
                  << "  " << std::scientific << std::setprecision(5)
                  << std::setw(12) << sensed(t.f)
                  << "  " << std::setprecision(2) << std::setw(9) << t.kktStat
                  << "  " << std::setw(9) << t.kktFeasEq
                  << "  " << std::setw(9) << t.kktFeasIneq
                  << "  " << std::fixed << std::setprecision(4) << std::setw(7) << t.alpha
                  << "  " << std::setw(6) << t.theta
                  << "  " << std::scientific << std::setprecision(2) << std::setw(8) << t.mu
                  << "  ";
        // active set + shadow prices
        for (std::size_t e = 0; e < nEq; ++e)
            std::cout << "[" << constraints_[eqIdx[e]].path << " eq lam="
                      << std::setprecision(3) << userLam(t.lambdaEq[e], e)
                      << lambdaBar(userLam(t.lambdaEq[e], e), userSig(t.sigmaLamEq), e) << "] ";
        for (std::size_t q = 0; q < nIneq; ++q)
            if (q < t.gActive.size() && t.gActive[q])
                std::cout << "[" << constraints_[ineqIdx[q]].path << " ACTIVE lam="
                          << std::setprecision(3) << t.lambdaIneq[q]
                          << lambdaBar(t.lambdaIneq[q], t.sigmaLamIneq, q) << "] ";
        if (!t.note.empty()) std::cout << " <- " << t.note;
        std::cout << "\n";
        if (!t.fdReport.empty()) std::cout << "        fd: " << t.fdReport << "\n";

        csv << t.iteration << "," << sensed(t.f);
        for (std::size_t i = 0; i < t.x.size(); ++i) csv << "," << t.x[i] * s[i];
        // per-constraint physical values
        solver::SQPResponse rr; rr.h = t.h; rr.g = t.g;
        for (std::size_t k = 0; k < constraints_.size(); ++k)
            csv << "," << userConstraintValue(rr, k);
        csv << "," << t.kktStat << "," << t.kktFeasEq << "," << t.kktFeasIneq
            << "," << t.kktCompl << "," << t.mu << "," << t.alpha << "\n";
    };

    if (pool)
        o.evalBlock = [&](const std::vector<sVector>& pts)
        { return evaluateResponsesPooled(*pool, pts, s, eqIdx, ineqIdx, needPost, lastCause); };
    auto R = solver::sqp(evaluateAll, x0, lo, hi, nEq, nIneq, o);
    if (pool)
        std::cerr << "[evaluation pool] sqp: largest jacobianThreads seen inside a child "
                  << childJacobianThreadsMax_ << " (per-child cap " << poolChildCap_ << ")\n";
    csv.close();

    // ----------------------------------------------------------------------
    //  Final report + the 5-line KKT certificate.
    // ----------------------------------------------------------------------
    std::cout << "\n=========================  Optimum (SQP)  ==========================\n"
              << "  status:        "
              << (R.converged ? "CONVERGED"
                  : R.stationaryUncertified ? "STATIONARY, NOT CERTIFIED" : "stopped")
              << "  (" << R.reason << ")\n"
              << "  iterations:    " << R.iterations
              << "   simulator runs: " << ledger_.total << "\n";
    //  Failed evaluations by cause (C186 (4)): silent when none failed.
    if (ledger_.failed() > 0)
        std::cout << "  failed evaluations: " << ledger_.failed() << " of "
                  << ledger_.total << "  (" << ledger_.byCause()
                  << ") -- each named above with its point; none entered"
                     " the objective or a constraint\n";
    //  One-sided differences taken because a perturbed evaluation FAILED
    //  (C178): announced per iteration in the trace, counted here.  Silent
    //  when none were taken, so every run that never hit one prints as before.
    if (R.fdOneSided > 0)
        std::cout << "  FD fallbacks:  " << R.fdOneSided
                  << " one-sided difference(s), the other side's simulation"
                     " FAILED (see the iteration notes)\n";
    //  QP linearisations inconsistent with the box, solved under Powell's
    //  relaxation (C178): announced per iteration, counted here.
    if (R.relaxedSteps > 0)
        std::cout << "  QP relaxed:    " << R.relaxedSteps
                  << " iteration(s) whose linearised constraints could not"
                     " all hold inside the box (Powell theta < 1, see the"
                     " iteration notes)\n";
    std::cout << "  best objective:" << std::scientific << std::setprecision(6)
              << "  " << sensed(R.f) << "\n"
              << "  best variables:\n";
    for (std::size_t i = 0; i < R.x.size(); ++i)
        std::cout << "    " << vars_[i].path << " = "
                  << std::fixed << std::setprecision(6) << R.x[i] * s[i] << "\n";

    std::cout << "  Lagrange multipliers (shadow prices):\n";
    for (std::size_t e = 0; e < nEq; ++e)
        std::cout << "    " << constraints_[eqIdx[e]].path
                  << "  (equality)    lambda = "
                  << std::scientific << std::setprecision(4) << userLam(R.lambdaEq[e], e)
                  << lambdaBar(userLam(R.lambdaEq[e], e), userSig(R.sigmaLamEq), e, true,
                               R.converged) << "\n";
    for (std::size_t q = 0; q < nIneq; ++q)
        std::cout << "    " << constraints_[ineqIdx[q]].path
                  << "  (inequality)  lambda = "
                  << std::scientific << std::setprecision(4) << R.lambdaIneq[q]
                  << lambdaBar(R.lambdaIneq[q], R.sigmaLamIneq, q,
                               q >= R.ineqActive.size() || R.ineqActive[q], R.converged)
                  << (R.lambdaIneq[q] > 1.0e-8 ? "   <- ACTIVE" : "") << "\n";
    if (fdAuto_)
    {
        std::cout << "  (error bars, printed on a certified run only: 2 sd of the gradient noise, first order, mapped through"
                     " the QP's own B-weighted multiplier map; they are ROUNDING-AND-STENCIL bars: they OMIT the"
                     " DISPLACEMENT OF x*"
                     " (the optimum itself moves with the noise), correlations between responses, the stopping error of"
                     " the units' own solvers (a bias that no finite difference removes: their declared tolerances,"
                     " flash `tolerance`, column `compositionTol`, tear `recycleTol`; measured on optim09 at 180 EUR/m3"
                     " against a bar of 0.13, C561) and the uncertainty of the active set; a rule of"
                     " our own, not a published one)\n";
        if (R.roundingFloorUsed)
            std::cout << "  (certificate: every response's noise is at the rounding floor, eps |f|; a stationarity"
                         " tolerance below the gradient's own rounding bar (3 sd) cannot be met by any finite"
                         " difference, so for such a component the tolerance is that bar -- rounding is the"
                         " floor of the certificate, C561)\n";
    }

    // ----------------------------------------------------------------------
    //  A KKT *certificate* is only valid when the SQP actually converged.
    //  No-silent-crutch: on a FAILED / stopped run the stored kkt* fields may
    //  be stale or unmeasurable (e.g. a singular QP gives no valid
    //  multipliers, so stationarity/complementarity are NaN) -- printing them
    //  as all-zeros would forge a perfect optimum.  Instead, label the run
    //  NOT CERTIFIED and surface the genuine feasibility of the returned
    //  point so the failure is visible.
    if (R.converged)
    {
        std::cout << "  --- KKT certificate (N&W 18.1) ---\n"
                  << "    stationarity   ||grad L||inf = "
                  << std::scientific << std::setprecision(3) << R.kktStat;
        //  C496 review 2, M1: under fdMode auto the tolerance printed is the one USED
        if (fdAuto_)
            std::cout << "   (per-component tolerance tolStat*S_j; the binding component: residual "
                      << R.statRes << " against its tolerance " << R.statResTol << ")\n";
        else
            std::cout << "   (tol " << o.tolStat << ")\n";
        std::cout << "    primal feas eq   max|h|       = " << R.kktFeasEq
                  << "   (tol " << o.tolFeasEq << ")\n"
                  << "    primal feas ineq max g+       = " << R.kktFeasIneq
                  << "   (tol " << o.tolFeasIneq << ")\n"
                  << "    complementarity  max|lam g|   = " << R.kktCompl
                  << "   (tol " << (fdAuto_ ? R.complTolUsed : o.tolCompl)
                  << (fdAuto_ ? ", scaled by the largest resolved multiplier" : "") << ")\n"
                  << "    dual feas        max(0,-lam)  = " << R.kktDualFeas
                  << "   (>= 0 required)\n";
    }
    else
    {
        std::cout << "  --- NO KKT certificate (run did NOT converge) ---\n"
                  << "    *** This point is NOT a certified optimum. ***\n"
                  << "    reason: " << R.reason << "\n"
                  << "    returned point is "
                  << (R.feasible ? "FEASIBLE (constraints met)"
                                 : "INFEASIBLE (constraints VIOLATED)") << "\n"
                  << "    stationarity   ||grad L||inf = "
                  << std::scientific << std::setprecision(3) << R.kktStat
                  << "   (NaN = unmeasurable: no valid QP multipliers)\n"
                  << "    primal feas eq   max|h|       = " << R.kktFeasEq
                  << "   (tol " << o.tolFeasEq << ")\n"
                  << "    primal feas ineq max g+       = " << R.kktFeasIneq
                  << "   (tol " << o.tolFeasIneq << ")\n";
    }
    if (fdAuto_)
    {
        std::cout << "    gradient error bar (3 sd), the component of grad L where it binds = ";
        if (std::isfinite(R.statBar))
            std::cout << std::scientific << std::setprecision(3) << R.statBar
                      << "   against that component's tolerance " << R.statTolUsed;
        else
            std::cout << "UNAVAILABLE (a verdict of CONVERGED is never given without it)";
        std::cout << "\n";
    }
    std::cout << "  history:       " << reportFile_
              << "\n====================================================================\n";

    // Publish the solution for programmatic consumers (paretoSweep): x in
    // USER units, f in the USER sense, plus the solver's own verdicts.
    lastX_.assign(n, 0.0);
    for (std::size_t i = 0; i < n; ++i) lastX_[i] = R.x[i] * s[i];
    lastF_         = sensed(R.f);
    lastConverged_ = R.converged;
    lastFeasible_  = R.feasible;

    // ----------------------------------------------------------------------
    //  Replay at the optimum so the case ends with the converged state.
    // ----------------------------------------------------------------------
    std::cout << "\n[replaying simulator at optimum]\n";
    auto clone = Dictionary::fromFile(flowsheetDict_->sourceName());
    StreamOverrides ov;
    for (const auto& [fp, fv] : fixedVars_)
        if (fp.rfind("streams.", 0) == 0)
             ov.set(StreamOverrides::fromDictPath(fp), fv);
        else clone->setScalarAtPath(fp, fv);
    for (std::size_t i = 0; i < n; ++i)
        if (vars_[i].path.rfind("streams.", 0) == 0)
            ov.set(StreamOverrides::fromDictPath(vars_[i].path), R.x[i] * s[i]);
        else
            clone->setScalarAtPath(vars_[i].path, R.x[i] * s[i]);
    auto finalResult = simulator_(clone, ov);
    if (const std::string why = simulationFailure(finalResult); !why.empty())
        throw std::runtime_error("OptimizationDriver(sqp): the replay at the"
            " optimum FAILED -- " + why + " -- although the evaluation at"
            " this point was accepted; the simulation is not reproducible"
            " here and no result is published");
    if (needPost)
    {
        auto chain = PostProcessor::buildChain(postDict_);
        for (auto& pp : chain) PostProcessor::runOrThrow(*pp, finalResult);
    }
    checkReplayClosure(finalResult);
    checkReplayAnswer(finalResult, "sqp");
    setFinalResult(finalResult);
    if (emitJson_) emitResultJson(std::cout, finalResult);

    return R.converged ? 0 : 1;
}

// ===========================================================================
//  Bayesian back-end (C499): a Gaussian-process surrogate, expected
//  improvement x probability of feasibility, the budget counted in
//  SIMULATIONS (src/solver/BayesOpt.H).  Opt-in; it has no multipliers, so no
//  shadow prices and no KKT certificate -- it says so and recommends `method
//  sqp` from its best point.  `options { budget 40; seed 499; eiTol 1e-4; }`.
// ===========================================================================
int OptimizationDriver::runBayesian()
{
    {
        const scalar err = solver::verifyBayesOpt(0);
        std::cout << "  [self-check]  Bayesian optimiser, Branin and a constrained"
                     " 2-D problem against their published optima, worst |df| = "
                  << std::scientific << std::setprecision(2) << err
                  << "   (gate passed)\n";
    }
    for (const auto& c : constraints_)
        if (c.op == Constraint::Op::Equals)
            throw std::runtime_error("OptimizationDriver(bayesian): equality"
                " constraints are not supported (the method has no multipliers"
                " and no way to hold an equality); use `method sqp`");
    const bool costNeedsPost = (objKind_ == Kind::Cost || objKind_ == Kind::CostTotal);
    if (costNeedsPost && !postDict_)
        throw std::runtime_error("OptimizationDriver: objective requires a"
            " post-processing chain, but the case has no system/postDict");
    const bool needPost = costNeedsPost || (postDict_ != nullptr);

    const std::size_t n = vars_.size();
    const std::size_t nIneq = constraints_.size();

    solver::BayesOptions bo;
    bo.budget = 40;
    if (outerDict_->found("options"))
    {
        auto op = outerDict_->subDict("options");
        if (op->found("budget")) bo.budget = static_cast<int>(op->lookupScalar("budget"));
        if (op->found("seed"))   bo.seed   = static_cast<unsigned>(op->lookupScalar("seed"));
        if (op->found("eiTol"))  bo.eiTol  = op->lookupScalar("eiTol");
        if (op->found("nInit"))  bo.nInit  = static_cast<int>(op->lookupScalar("nInit"));
    }
    bo.feasTol = 1.0e-6;
    bo.isInt.assign(n, false);
    sVector lo(n), hi(n);
    bo.x0.assign(n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
    {
        lo[i] = vars_[i].lo;
        hi[i] = vars_[i].hi;
        bo.x0[i] = vars_[i].x0;
        bo.isInt[i] = vars_[i].isInt;
    }

    std::cout << "\n=======================  Optimisation (Bayesian)  ==================\n"
              << "  method:        bayesian  (Gaussian process, expected improvement x"
                 " probability of feasibility)\n"
              << "  budget:        " << bo.budget << " simulations, seed " << bo.seed << "\n";
    for (const auto& v : vars_)
        std::cout << "    " << v.path << "   range [" << v.lo << ", " << v.hi
                  << "]   first design point " << v.x0 << "\n";
    std::cout << "  objective:     '" << objPath_ << "'   "
              << (objSense_ == Sense::Minimise ? "minimise" : "maximise") << "\n"
              << "====================================================================\n";

    std::ostringstream sink;
    auto evaluate = [&](const sVector& x) -> solver::BayesResponse
    {
        ++ledger_.total;
        solver::BayesResponse out;
        out.g.assign(nIneq, 0.0);
        auto clone = Dictionary::fromFile(flowsheetDict_->sourceName());
        StreamOverrides ov;
        for (const auto& [fp, fv] : fixedVars_)
            if (fp.rfind("streams.", 0) == 0)
                 ov.set(StreamOverrides::fromDictPath(fp), fv);
            else clone->setScalarAtPath(fp, fv);
        for (std::size_t i = 0; i < n; ++i)
            if (vars_[i].path.rfind("streams.", 0) == 0)
                ov.set(StreamOverrides::fromDictPath(vars_[i].path), x[i]);
            else
                clone->setScalarAtPath(vars_[i].path, x[i]);
        auto* coutBuf = std::cout.rdbuf(sink.rdbuf());
        auto* cerrBuf = std::cerr.rdbuf(sink.rdbuf());
        Fail kind = Fail::None;
        std::string cause;
        try
        {
            auto result = simulator_(clone, ov);
            cause = simulationFailure(result);
            if (!cause.empty()) kind = Fail::NotConverged;
            else if (closureViolated(result, cause)) kind = Fail::Closure;
            else
            {
                if (needPost)
                {
                    auto chain = PostProcessor::buildChain(postDict_);
                    for (auto& pp : chain) PostProcessor::runOrThrow(*pp, result);
                }
                const scalar f = extractObjective(result, objKind_, objPath_, objTerms_);
                out.f = (objSense_ == Sense::Maximise) ? -f : f;
                for (std::size_t q = 0; q < nIneq; ++q)
                {
                    const auto& c = constraints_[q];
                    const scalar resp = extractResponse(result, c.path, "constraint");
                    out.g[q] = (c.op == Constraint::Op::AtMost) ? (resp - c.rhs)
                                                                : (c.rhs - resp);
                }
                bool fin = std::isfinite(out.f);
                for (scalar v : out.g) fin = fin && std::isfinite(v);
                if (!fin)
                {
                    kind  = Fail::NonFinite;
                    cause = "the objective or a constraint response is not finite";
                }
            }
        }
        catch (const std::exception& e)
        {
            kind  = Fail::Threw;
            cause = std::string("the simulator threw: ") + e.what();
        }
        std::cout.rdbuf(coutBuf);
        std::cerr.rdbuf(cerrBuf);
        sink.str(""); sink.clear();
        if (kind != Fail::None)
        {
            out.ok = false;
            out.failCause = cause;
            noteFailedEvaluation(kind, cause, x);
        }
        return out;
    };

    const auto R = solver::bayesOpt(evaluate, lo, hi, nIneq, bo);

    std::ofstream csv(reportFile_);
    if (!csv)
        throw std::runtime_error("OptimizationDriver: cannot open '"
            + reportFile_ + "' for writing");
    csv << "sim,f,feasible";
    for (const auto& v : vars_) csv << "," << v.path;
    for (const auto& c : constraints_) csv << ",g[" << c.path << "]";
    csv << ",predMean,predSd,ei,pFeas\n";
    for (const auto& P : R.history)
    {
        csv << P.index << "," << ((objSense_ == Sense::Maximise) ? -P.f : P.f)
            << "," << (P.feasible ? 1 : 0);
        for (double v : P.x) csv << "," << v;
        for (double v : P.g) csv << "," << v;
        csv << "," << ((objSense_ == Sense::Maximise) ? -P.predMean : P.predMean)
            << "," << P.predSd << "," << P.ei << "," << P.pFeas << "\n";
    }
    csv.close();

    std::cout << "\n=========================  Optimum (Bayesian)  =====================\n"
              << "  status:        " << (R.feasible ? "FEASIBLE POINT FOUND" : "NO FEASIBLE POINT")
              << "  (" << R.reason << ")\n"
              << "  simulator runs: " << ledger_.total << "\n";
    if (ledger_.failed() > 0)
        std::cout << "  failed evaluations: " << ledger_.failed() << " of "
                  << ledger_.total << "  (" << ledger_.byCause()
                  << ") -- none entered a surrogate as a number\n";
    std::cout << "  best objective:" << std::scientific << std::setprecision(6) << "  "
              << ((objSense_ == Sense::Maximise) ? -R.f : R.f) << "\n"
              << "  best variables:\n";
    for (std::size_t i = 0; i < R.x.size(); ++i)
        std::cout << "    " << vars_[i].path << " = " << std::fixed
                  << std::setprecision(6) << R.x[i] << "\n";
    std::cout << "  NO multipliers: no shadow prices and no KKT certificate;"
                 " `method sqp` from this point gives both\n"
              << "  history:       " << reportFile_
              << "\n====================================================================\n";

    if (R.x.size() != n)
        throw std::runtime_error("OptimizationDriver(bayesian): every one of the "
            + std::to_string(ledger_.total) + " evaluation(s) FAILED ("
            + ledger_.byCause() + ") -- there is no converged simulation to read the"
              " objective from, so no optimum is reported.  Each failure is named"
              " above with its point.");

    lastX_ = R.x;
    lastF_ = (objSense_ == Sense::Maximise) ? -R.f : R.f;
    lastConverged_ = R.feasible;
    lastFeasible_  = R.feasible;

    std::cout << "\n[replaying simulator at optimum]\n";
    auto clone = Dictionary::fromFile(flowsheetDict_->sourceName());
    StreamOverrides ov;
    for (const auto& [fp, fv] : fixedVars_)
        if (fp.rfind("streams.", 0) == 0)
             ov.set(StreamOverrides::fromDictPath(fp), fv);
        else clone->setScalarAtPath(fp, fv);
    for (std::size_t i = 0; i < n; ++i)
        if (vars_[i].path.rfind("streams.", 0) == 0)
            ov.set(StreamOverrides::fromDictPath(vars_[i].path), R.x[i]);
        else
            clone->setScalarAtPath(vars_[i].path, R.x[i]);
    auto finalResult = simulator_(clone, ov);
    if (const std::string why = simulationFailure(finalResult); !why.empty())
        throw std::runtime_error("OptimizationDriver(bayesian): the replay at the"
            " optimum FAILED -- " + why);
    if (needPost)
    {
        auto chain = PostProcessor::buildChain(postDict_);
        for (auto& pp : chain) PostProcessor::runOrThrow(*pp, finalResult);
    }
    checkReplayClosure(finalResult);
    checkReplayAnswer(finalResult, "bayesian");
    setFinalResult(finalResult);
    if (emitJson_) emitResultJson(std::cout, finalResult);
    return R.feasible ? 0 : 1;
}

// ---------------------------------------------------------------------------
//  Integer enumeration (Front 4c, forum #102.6/#103): the glass-box choice.
//  Every integer value is a NEW run -- a fresh child driver with the value
//  BAKED into every flowsheet clone (a changed nStages rebuilds the unit;
//  a late parameter mutation on a sized object would lie).  The FULL table
//  is emitted, failures and infeasible values included; the best
//  converged-feasible value is replayed as the final result.
// ---------------------------------------------------------------------------
int OptimizationDriver::runIntegerEnumeration()
{
    std::size_t intIdx = vars_.size();
    for (std::size_t i = 0; i < vars_.size(); ++i)
        if (vars_[i].isInt)
        {
            if (intIdx != vars_.size())
                throw std::runtime_error("OptimizationDriver: more than one"
                    " `integer;` variable ('" + vars_[intIdx].path + "' and '"
                    + vars_[i].path + "') -- the exhaustive product is not"
                    " supported yet; enumerate one and sweep the other, or"
                    " ask the design forum for the cartesian version");
            intIdx = i;
        }
    const Var iv = vars_[intIdx];
    const long lo = static_cast<long>(iv.lo), hi = static_cast<long>(iv.hi);

    std::cout << "\n==================  Integer enumeration  ==================\n"
              << "  " << iv.path << " in {" << lo << " .. " << hi << "} -- one"
                 " FULL run per value (fresh unit each time), best kept.\n"
              << "===========================================================\n";

    std::ofstream csv("integer_enumeration.csv");
    csv << iv.path << ",objective,converged,feasible\n";

    struct Row { long v; scalar f; bool conv, feas; };
    std::vector<Row> rows;
    std::unique_ptr<OptimizationDriver> best;
    long bestV = lo;

    //  Builds the inner driver of one integer value (the value BAKED in).
    auto makeInner = [&](long v) { return this->makeInner(iv.path, v); };

    if (madsPool_)
    {
        //  C587 S-A5: each value's inner problem in a child of the pool.  The
        //  child captures what the inner run prints and returns it with the
        //  row; the parent prints in list order, so the stdout is the serial
        //  run's.  An inner driver never opens a pool of its own.
        const std::size_t nValues = static_cast<std::size_t>(hi - lo + 1);
        auto pool = makeOuterPool("integer enumeration", nValues);
        std::vector<sVector> xs;
        for (long v = lo; v <= hi; ++v) xs.push_back(sVector{static_cast<scalar>(v)});
        const auto recs = pool->run(xs, [&](const sVector& xv) -> EvalRecord
        {
            const long v = std::lround(xv[0]);
            EvalRecord rec;
            std::ostringstream sink;
            auto* coutBuf = std::cout.rdbuf(sink.rdbuf());
            std::unique_ptr<OptimizationDriver> drv;
            EvaluationLedger L;
            try
            {
                drv = makeInner(v);
                drv->disablePool();
                drv->run();
                L = drv->evaluations();
            }
            catch (const std::exception& e)
            {
                std::cout << "  [enumeration] " << iv.path << " = " << v
                          << " FAILED (" << e.what() << ")\n";
                //  As the serial loop: a child that refused still counted its
                //  evaluations; its row is empty (no objective, not converged).
                if (drv) L = drv->evaluations();
                drv.reset();
            }
            std::cout.rdbuf(coutBuf);
            rec.ok   = true;
            rec.f    = drv ? drv->solutionF() : std::numeric_limits<scalar>::quiet_NaN();
            rec.c = { drv && drv->solutionConverged() ? 1.0 : 0.0,
                      drv && drv->solutionFeasible()  ? 1.0 : 0.0,
                      static_cast<scalar>(L.total), static_cast<scalar>(L.notConverged),
                      static_cast<scalar>(L.threw), static_cast<scalar>(L.nonFinite),
                      static_cast<scalar>(L.closure), static_cast<scalar>(L.crashed),
                      static_cast<scalar>(L.timedOut) };
            rec.text = sink.str();
            return rec;
        });
        noteChildThreads(recs);
        scalar bestF = 0.0;
        bool haveBest = false;
        for (long v = lo; v <= hi; ++v)
        {
            const EvalRecord& rec = recs[static_cast<std::size_t>(v - lo)];
            std::cout << "\n---- " << iv.path << " = " << v << " ----\n";
            Row r{v, std::numeric_limits<scalar>::quiet_NaN(), false, false};
            if (rec.outcome != PoolOutcome::Completed || rec.c.size() != 9)
            {
                std::cout << "  [enumeration] " << iv.path << " = " << v << " FAILED ("
                          << (rec.cause.empty() ? "the evaluation did not return a record"
                                                : rec.cause) << ")\n";
                ++ledger_.total;
                if (rec.outcome == PoolOutcome::TimedOut) ++ledger_.timedOut;
                else                                      ++ledger_.crashed;
            }
            else
            {
                std::cout << rec.text;
                r.f = rec.f; r.conv = rec.c[0] != 0.0; r.feas = rec.c[1] != 0.0;
                EvaluationLedger L;
                L.total = static_cast<int>(rec.c[2]); L.notConverged = static_cast<int>(rec.c[3]);
                L.threw = static_cast<int>(rec.c[4]); L.nonFinite = static_cast<int>(rec.c[5]);
                L.closure = static_cast<int>(rec.c[6]); L.crashed = static_cast<int>(rec.c[7]);
                L.timedOut = static_cast<int>(rec.c[8]);
                ledger_.add(L);
                if (pool->forks()) EvaluationPool::noteRemotePasses(static_cast<std::size_t>(L.total));
            }
            rows.push_back(r);
            csv << v << "," << r.f << "," << (r.conv ? 1 : 0)
                << "," << (r.feas ? 1 : 0) << "\n";
            if (r.conv && r.feas)
            {
                const bool better = !haveBest
                    || (objSense_ == Sense::Minimise ? r.f < bestF : r.f > bestF);
                if (better) { bestF = r.f; bestV = v; haveBest = true; }
            }
        }
        //  The published result is the best value's inner run, made again in
        //  THIS process with its output discarded (a result object cannot cross
        //  the pipe); the child's own run is the one printed above.
        if (haveBest)
        {
            std::ostringstream discard;
            auto* coutBuf = std::cout.rdbuf(discard.rdbuf());
            auto* cerrBuf = std::cerr.rdbuf(discard.rdbuf());
            try
            {
                best = makeInner(bestV);
                best->disablePool();
                best->run();
            }
            catch (...)
            {
                std::cout.rdbuf(coutBuf);
                std::cerr.rdbuf(cerrBuf);
                throw;
            }
            std::cout.rdbuf(coutBuf);
            std::cerr.rdbuf(cerrBuf);
            std::cerr << "[evaluation pool] integer enumeration: the best value's inner run"
                         " was made once more in the parent to publish its result"
                         " (largest jacobianThreads seen inside a child "
                      << childJacobianThreadsMax_ << ", per-child cap " << poolChildCap_
                      << ")\n";
        }
    }
    else
    {
    for (long v = lo; v <= hi; ++v)
    {
        std::cout << "\n---- " << iv.path << " = " << v << " ----\n";
        std::unique_ptr<OptimizationDriver> drv;
        try
        {
            drv = makeInner(v);
            drv->run();
            ledger_.add(drv->evaluations());
        }
        catch (const std::exception& e)
        {
            std::cout << "  [enumeration] " << iv.path << " = " << v
                      << " FAILED (" << e.what() << ")\n";
            //  A child that refused (every evaluation failed) still counted
            //  its evaluations: the enumeration's ledger keeps them.
            if (drv) ledger_.add(drv->evaluations());
            drv.reset();
        }
        Row r{v, std::numeric_limits<scalar>::quiet_NaN(), false, false};
        if (drv)
        {
            r.f = drv->solutionF();
            r.conv = drv->solutionConverged();
            r.feas = drv->solutionFeasible();
        }
        rows.push_back(r);
        csv << v << "," << r.f << "," << (r.conv ? 1 : 0)
            << "," << (r.feas ? 1 : 0) << "\n";
        if (r.conv && r.feas)
        {
            const bool better = !best
                || (objSense_ == Sense::Minimise ? r.f < best->solutionF()
                                                 : r.f > best->solutionF());
            if (better) { best = std::move(drv); bestV = v; }
        }
    }
    }
    csv.close();

    std::cout << "\n  " << std::setw(10) << iv.path << "   objective"
                 "   converged feasible\n";
    for (const auto& r : rows)
        std::cout << "  " << std::setw(10) << r.v << "   "
                  << std::scientific << std::setprecision(5) << r.f
                  << "   " << (r.conv ? "yes" : "NO ")
                  << "        " << (r.feas ? "yes" : "NO")
                  << (best && r.v == bestV ? "   <-- BEST" : "") << "\n";
    //  Failed evaluations across every value, by cause (C186 (4)): silent
    //  when none failed.
    if (ledger_.failed() > 0)
        std::cout << "  failed evaluations across the enumeration: "
                  << ledger_.failed() << " of " << ledger_.total << " ("
                  << ledger_.byCause() << ") -- each named above with its"
                     " point; none entered any objective\n";

    if (!best)
    {
        std::cout << "\n  Integer enumeration: NO converged-feasible value --"
                     " the table above is the honest answer.\n";
        return 1;
    }
    std::cout << "\n  Best: " << iv.path << " = " << bestV
              << "  (objective " << best->solutionF() << ")\n"
              << "  Full table: integer_enumeration.csv\n";

    //  The winner, published like any other solution: x in the order the case
    //  declares its variables, the integer in its place.
    lastX_.assign(vars_.size(), 0.0);
    for (std::size_t i = 0, k = 0; i < vars_.size(); ++i)
        lastX_[i] = (i == intIdx) ? static_cast<scalar>(bestV) : best->solutionX().at(k++);
    lastF_         = best->solutionF();
    lastConverged_ = true;
    lastFeasible_  = true;

    if (best->hasFinalResult())
    {
        SimulationResult rep = best->finalResult();
        auto& ek = rep.kpis["enumeration"];
        ek["best_value"]  = static_cast<scalar>(bestV);
        ek["values_total"] = static_cast<scalar>(rows.size());
        std::size_t nOk = 0;
        for (const auto& r : rows) if (r.conv && r.feas) ++nOk;
        ek["values_converged_feasible"] = static_cast<scalar>(nOk);
        setFinalResult(rep);
        if (emitJson_) emitResultJson(std::cout, rep);
    }
    return 0;
}

// ---------------------------------------------------------------------------
//  Several integer variables (solver/IntegerSearch.H).
// ---------------------------------------------------------------------------
void OptimizationDriver::solveIntegerTrial(const std::vector<std::size_t>& ints,
                                           const std::vector<std::size_t>& conts,
                                           const std::vector<scalar>& warmX,
                                           solver::IntegerTrial& t, EvaluationLedger& L) const
{
    using Status = solver::IntegerTrial::Status;
    std::vector<std::pair<std::string, scalar>> fixed;
    for (std::size_t k = 0; k < ints.size(); ++k)
        fixed.emplace_back(vars_[ints[k]].path, static_cast<scalar>(t.z[k]));

    //  Warm first, then cold if that did not give a solution: a start is an
    //  execution aid and must not decide whether a design exists.
    const bool warm = !conts.empty() && warmX.size() == conts.size();
    for (int pass = warm ? 0 : 1; pass < 2 && t.status != Status::Solved; ++pass)
    {
        solver::IntegerTrial got;
        auto drv = makeInner(fixed);
        drv->disablePool();
        try
        {
            if (pass == 0) drv->setInitialX(warmX);
            drv->run();
        }
        catch (const std::exception&) { L.add(drv->evaluations()); continue; }
        L.add(drv->evaluations());
        if (!drv->hasFinalResult() || drv->solutionX().size() != conts.size()) continue;
        got.z = t.z;
        got.x = drv->solutionX();
        got.f = objSense_ == Sense::Maximise ? -drv->solutionF() : drv->solutionF();
        if (drv->solutionConverged() && drv->solutionFeasible()) got.status = Status::Solved;
        else
        {
            got.status = Status::Infeasible;
            for (const auto& c : constraints_)
            {
                const ConstraintEval e = evaluateConstraint(c, drv->finalResult(), "integer search");
                if (!e.evaluated) { got.status = Status::Failed; break; }
                got.violation += std::pow(std::max(scalar(0.0), e.residual), 2);
            }
        }
        if (got.status < t.status
            || (got.status == Status::Infeasible && got.violation < t.violation)) t = got;
    }
}

int OptimizationDriver::runIntegerSearch()
{
    using solver::IntegerTrial;
    using Status = IntegerTrial::Status;
    std::vector<std::size_t> ints, conts;
    for (std::size_t i = 0; i < vars_.size(); ++i) (vars_[i].isInt ? ints : conts).push_back(i);
    const std::size_t nI = ints.size(), nC = conts.size();
    solver::IntVector lo, hi, start;
    for (std::size_t i : ints)
    {
        lo.push_back(std::lround(vars_[i].lo));
        hi.push_back(std::lround(vars_[i].hi));
        start.push_back(std::lround(vars_[i].x0));
    }
    auto sensed = [this](scalar f) { return objSense_ == Sense::Maximise ? -f : f; };

    solver::IntegerSearchOptions o;
    o.mode = intSearch_ == "exhaustive"    ? solver::IntegerSearchOptions::Mode::Exhaustive
           : intSearch_ == "neighbourhood" ? solver::IntegerSearchOptions::Mode::Neighbourhood
                                           : solver::IntegerSearchOptions::Mode::Auto;
    o.enumerateUpTo  = intEnumerateUpTo_;
    o.maxSubproblems = intMaxSub_;
    o.starts         = intStarts_;

    std::cout << "\n====================  Integer search  =====================\n";
    for (std::size_t i : ints)
        std::cout << "  " << vars_[i].path << " in {" << std::lround(vars_[i].lo) << " .. "
                  << std::lround(vars_[i].hi) << "}, start " << std::lround(vars_[i].x0) << "\n";
    std::cout << "  Each row below is one subproblem: the integers held, the " << nC
              << " continuous variable(s) optimised by the declared method.\n"
              << "===========================================================\n  ";
    for (std::size_t k = 0; k < nI; ++k) std::cout << std::setw(7) << ("n" + std::to_string(k + 1));
    std::cout << "        objective   status\n";

    std::ofstream csv("integer_search.csv");
    for (std::size_t i : ints)  csv << vars_[i].path << ",";
    for (std::size_t i : conts) csv << vars_[i].path << ",";
    csv << "objective,status,violation\n";
    auto word = [](Status s)
    { return s == Status::Solved ? "solved" : s == Status::Infeasible ? "infeasible" : "failed"; };

    o.onBlock = [&](const std::vector<IntegerTrial>& got, const std::string& why,
                    const IntegerTrial* best)
    {
        std::cout << "  -- " << why << "\n";
        for (const auto& t : got)
        {
            std::cout << "  ";
            for (long v : t.z) { std::cout << std::setw(7) << v; csv << v << ","; }
            for (std::size_t k = 0; k < nC; ++k)
                csv << (k < t.x.size() ? t.x[k] : std::numeric_limits<scalar>::quiet_NaN()) << ",";
            std::cout << "  ";
            if (t.status == Status::Failed) std::cout << std::setw(15) << "-";
            else std::cout << std::setw(15) << std::scientific << std::setprecision(6) << sensed(t.f);
            std::cout << "   " << word(t.status)
                      << (best && best->z == t.z ? "   <- best so far" : "") << "\n";
            csv << (t.status == Status::Failed ? std::numeric_limits<scalar>::quiet_NaN() : sensed(t.f))
                << "," << word(t.status) << "," << t.violation << "\n";
        }
        csv.flush();
    };

    std::unique_ptr<EvaluationPool> pool;
    if (madsPool_) pool = makeOuterPool("integer search", 2 * nI);
    auto solveBlock = [&](const std::vector<solver::IntVector>& zs, const sVector& warm)
    {
        //  One subproblem, its console silenced: the table is the trace.
        auto body = [&](const sVector& zv) -> EvalRecord
        {
            IntegerTrial t;
            for (scalar v : zv) t.z.push_back(std::lround(v));
            EvaluationLedger L;
            std::ostringstream sink;
            std::ios fmt(nullptr);
            fmt.copyfmt(std::cout);
            auto* outBuf = std::cout.rdbuf(sink.rdbuf());
            auto* errBuf = std::cerr.rdbuf(sink.rdbuf());
            try { solveIntegerTrial(ints, conts, warm, t, L); }
            catch (...) { std::cout.rdbuf(outBuf); std::cerr.rdbuf(errBuf); throw; }
            std::cout.rdbuf(outBuf); std::cerr.rdbuf(errBuf);
            std::cout.copyfmt(fmt);
            EvalRecord rec;
            rec.ok = true;
            rec.f  = t.f;
            rec.c  = { static_cast<scalar>(t.status), t.violation,
                       static_cast<scalar>(L.total), static_cast<scalar>(L.notConverged),
                       static_cast<scalar>(L.threw), static_cast<scalar>(L.nonFinite),
                       static_cast<scalar>(L.closure), static_cast<scalar>(L.crashed),
                       static_cast<scalar>(L.timedOut) };
            rec.c.insert(rec.c.end(), t.x.begin(), t.x.end());
            return rec;
        };
        std::vector<sVector> xs;
        for (const auto& z : zs) xs.emplace_back(z.begin(), z.end());
        std::vector<EvalRecord> recs;
        if (pool) { recs = pool->run(xs, body); noteChildThreads(recs); }
        else for (const auto& x : xs) recs.push_back(body(x));

        std::vector<IntegerTrial> out(zs.size());
        for (std::size_t k = 0; k < zs.size(); ++k)
        {
            const EvalRecord& rec = recs[k];
            out[k].z = zs[k];
            if (pool && (rec.outcome != PoolOutcome::Completed || rec.c.size() < 9))
            {
                ++ledger_.total;
                ++(rec.outcome == PoolOutcome::TimedOut ? ledger_.timedOut : ledger_.crashed);
                continue;                                     // Failed
            }
            out[k].status    = static_cast<Status>(static_cast<int>(rec.c[0]));
            out[k].f         = rec.f;
            out[k].violation = rec.c[1];
            out[k].x.assign(rec.c.begin() + 9, rec.c.end());
            EvaluationLedger L;
            L.total = static_cast<int>(rec.c[2]);     L.notConverged = static_cast<int>(rec.c[3]);
            L.threw = static_cast<int>(rec.c[4]);     L.nonFinite = static_cast<int>(rec.c[5]);
            L.closure = static_cast<int>(rec.c[6]);   L.crashed = static_cast<int>(rec.c[7]);
            L.timedOut = static_cast<int>(rec.c[8]);
            ledger_.add(L);
            if (pool && pool->forks())
                EvaluationPool::noteRemotePasses(static_cast<std::size_t>(L.total));
        }
        return out;
    };

    const auto R = solver::integerSearch(solveBlock, start, lo, hi, o);
    csv.close();

    std::cout << "\n  Integer search: " << R.subproblems << " subproblem(s) of "
              << std::fixed << std::setprecision(0) << R.combinations << " combination(s), "
              << ledger_.total << " simulation(s)";
    if (ledger_.failed() > 0)
        std::cout << " (" << ledger_.failed() << " failed: " << ledger_.byCause() << ")";
    std::cout << "\n  Full table: integer_search.csv\n";
    if (!R.found)
    {
        std::cout << "  NO feasible converged combination was found (" << R.reason << ")";
        if (R.subproblems > 0 && R.best.status == Status::Infeasible)
        {
            std::cout << "; least violation at";
            for (long v : R.best.z) std::cout << " " << v;
        }
        std::cout << ".\n";
        return 1;
    }

    lastX_.assign(vars_.size(), 0.0);
    std::vector<std::pair<std::string, scalar>> all;
    for (std::size_t k = 0; k < nI; ++k) lastX_[ints[k]]  = static_cast<scalar>(R.best.z[k]);
    for (std::size_t k = 0; k < nC; ++k) lastX_[conts[k]] = R.best.x[k];
    std::cout << "\n  Best: objective " << std::scientific << std::setprecision(6)
              << sensed(R.best.f) << " at\n";
    for (std::size_t i = 0; i < vars_.size(); ++i)
    {
        all.emplace_back(vars_[i].path, lastX_[i]);
        std::cout << "    " << vars_[i].path << " = " << std::fixed
                  << std::setprecision(vars_[i].isInt ? 0 : 6) << lastX_[i] << "\n";
    }
    if (R.exhaustive)
        std::cout << "  Every combination was tried: no other one is better, as each"
                     " subproblem was solved (its method is local).\n";
    else if (R.complete)
        std::cout << "  No combination that differs by one in one or two integers is better, as"
                     " each subproblem was solved.  This is a LOCAL optimum, not a global one.\n";
    else
        std::cout << "  STOPPED: " << R.reason << "; a neighbour may be better.  Raise"
                     " `maxSubproblems`.\n";
    if (R.unknown > 0)
        std::cout << "  " << R.unknown << " of the combinations this rests on gave no state at"
                     " all: their value is UNKNOWN, not worse.\n";

    //  The state published: one simulation at the solution, checked against it.
    std::cout << "\n[replaying simulator at optimum]\n";
    auto final = makeInner(all);
    final->disablePool();
    final->run();
    lastF_         = sensed(R.best.f);
    lastConverged_ = R.complete;
    lastFeasible_  = true;
    SimulationResult rep = final->finalResult();
    checkReplayAnswer(rep, "integer search");
    auto& ek = rep.kpis["integerSearch"];
    ek["subproblems"]        = static_cast<scalar>(R.subproblems);
    ek["combinations"]       = R.combinations;
    ek["exhaustive"]         = R.exhaustive ? 1.0 : 0.0;
    ek["neighbourhood_done"] = R.complete ? 1.0 : 0.0;
    ek["unknown"]            = static_cast<scalar>(R.unknown);
    setFinalResult(rep);
    if (emitJson_) emitResultJson(std::cout, rep);
    return R.complete ? 0 : 1;
}

} // namespace Choupo
