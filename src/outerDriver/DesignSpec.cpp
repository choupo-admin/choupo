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

#include "DesignSpec.H"
#include "ResponseExtractor.H"
#include "core/InfeasibleTrial.H"
#include "core/Advisory.H"
#include "core/Dictionary.H"
#include "postProcessing/PostProcessor.H"
#include "solver/NewtonND.H"
#include "streams/StreamOverrides.H"

#include "thermo/RecordResolver.H"
#include <algorithm>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <limits>
#include <optional>
#include <sstream>
#include <stdexcept>

namespace Choupo {

DesignSpec::Largest DesignSpec::largestOf(const SimulationResult& r,
                                          const Target& tg)
{
    Largest L;
    L.value = -std::numeric_limits<scalar>::infinity();
    for (const auto& p : tg.paths)
    {
        const scalar v = extractResponse(r, p, "DesignSpec");
        if (v > L.value) { L.value = v; L.path = p; }
    }
    for (const auto& p : tg.paths)
        if (p != L.path
            && L.value - extractResponse(r, p, "DesignSpec") <= tg.tol)
        { L.tiedWith = p; break; }
    return L;
}

//  ONE place writes a point x into a case (every evaluation and the replay):
//  a `streams.` variable through the stream-state channel, any other through
//  variables.X, which every `$X` reader sees live; a declared `complement`
//  gets 1 - x beside it (C767).
void DesignSpec::applyVariables_(const sVector& x, Dictionary& clone,
                                 StreamOverrides& ov) const
{
    for (std::size_t i = 0; i < vars_.size(); ++i)
    {
        const scalar xi = std::clamp(x[i], vars_[i].lo, vars_[i].hi);
        if (vars_[i].variable.rfind("streams.", 0) == 0)
            ov.set(StreamOverrides::fromDictPath(vars_[i].variable), xi);
        else
        {
            clone.setScalarAtPath("variables." + vars_[i].variable, xi);
            if (!vars_[i].complement.empty())
                clone.setScalarAtPath("variables." + vars_[i].complement, 1.0 - xi);
        }
    }
}

DesignSpec::DesignSpec(const DictPtr& dict)
{
    auto manip = dict->lookupDictList("manipulate");
    if (manip.empty())
        throw std::runtime_error("DesignSpec: `manipulate` list is empty");
    for (auto& m : manip)
    {
        Manipulate v;
        v.variable = m->lookupWord("variable");
        // initial / min / max are read with the dict's optional unit
        // suffix; the parser converts to canonical SI on the
        // way in.  So  `initial 100 kPa;`  yields 1e5 (Pa) here.
        //  C435: `initial` is OPTIONAL and defaults to the variable's value
        //  in the case (resolved in run(), where the case is known), so a
        //  starting point has ONE home unless the author declares another.
        v.hasInitial = m->found("initial");
        v.initial  = v.hasInitial ? m->lookupScalar("initial") : 0.0;
        //  C767: `complement f_HP;` -- the driver writes 1 - x into
        //  variables.f_HP with every x it writes, so the two fractions of a
        //  two-way split are ONE unknown and always sum to one.
        v.complement = m->lookupWordOrDefault("complement", "");
        if (!v.complement.empty() && v.variable.rfind("streams.", 0) == 0)
            throw std::runtime_error("DesignSpec: `complement` on '" + v.variable
                + "': a complement is a case variable written beside a case"
                " variable, never beside a stream-state channel");
        v.lo       = m->lookupScalarOrDefault("min",
                        -std::numeric_limits<scalar>::infinity());
        v.hi       = m->lookupScalarOrDefault("max",
                         std::numeric_limits<scalar>::infinity());
        if (v.lo >= v.hi)
            throw std::runtime_error("DesignSpec: min >= max on variable '"
                + v.variable + "'");
        if (v.hasInitial && (v.initial < v.lo || v.initial > v.hi))
            throw std::runtime_error("DesignSpec: initial outside [min,max]"
                " on variable '" + v.variable + "'");
        vars_.push_back(std::move(v));
    }

    auto tgs = dict->lookupDictList("targets");
    if (tgs.empty())
        throw std::runtime_error("DesignSpec: `targets` list is empty");
    for (auto& t : tgs)
    {
        Target tg;
        // Pick form: equality if `lhs` is present, largest-of if
        // `largestOf` is, value otherwise.
        if (t->found("largestOf"))
        {
            if (t->found("path") || t->found("lhs") || t->found("rhs"))
                throw std::runtime_error("DesignSpec: a target with"
                    " `largestOf` names its quantities there -- `path`,"
                    " `lhs` or `rhs` beside it would be a second target in"
                    " one entry.  Keep one form.");
            tg.kind  = Target::Kind::LargestOf;
            tg.paths = t->lookupWordList("largestOf");
            if (tg.paths.size() < 2)
                throw std::runtime_error("DesignSpec: `largestOf` needs at"
                    " least two quantities (it names "
                    + std::to_string(tg.paths.size()) + "); one quantity is"
                      " the plain `path` form.");
            tg.value = t->lookupScalar("value");
        }
        else if (t->found("lhs") || t->found("rhs"))
        {
            // `{ lhs <pathA>;  rhs <pathB>;  tol <X>; }` ---
            // enforces resp(A) = resp(B).
            tg.kind = Target::Kind::Equality;
            tg.lhs  = t->lookupWord("lhs");
            tg.rhs  = t->lookupWord("rhs");
        }
        else
        {
            tg.kind  = Target::Kind::Value;
            tg.path  = t->lookupWord("path");
            // `value` carries its own unit suffix (e.g.
            // `value 1125 kg/h;`); parser converts to canonical SI.
            tg.value = t->lookupScalar("value");
        }
        tg.tol = t->lookupScalarOrDefault("tol", 1.0e-6);
        if (tg.tol <= 0.0)
            throw std::runtime_error("DesignSpec: target tol must be > 0");
        targets_.push_back(std::move(tg));
    }

    if (vars_.size() != targets_.size())
        throw std::runtime_error("DesignSpec: dim(manipulate) ("
            + std::to_string(vars_.size()) + ") must equal dim(targets) ("
            + std::to_string(targets_.size()) + ")");

    if (dict->found("options"))
    {
        auto o = dict->subDict("options");
        maxIter_ = static_cast<int>(o->lookupScalarOrDefault("maxIter",  scalar(maxIter_)));
        tolF_    = o->lookupScalarOrDefault("tolF",    tolF_);
        fdStep_  = o->lookupScalarOrDefault("fdStep",  fdStep_);
    }
    if (dict->found("report"))
    {
        auto r = dict->subDict("report");
        reportFile_ = r->lookupWordOrDefault("file", reportFile_);
        records::refuseStandardsWrite("designSpec", "file", reportFile_);
    }
}

int DesignSpec::run()
{
    if (!simulator_)
        throw std::runtime_error("DesignSpec::run: simulator functor not set");
    if (!flowsheetDict_)
        throw std::runtime_error("DesignSpec::run: flowsheetDict not set");

    const std::size_t n = vars_.size();

    // A `streams.` variable is the driver's hand on STREAM STATE -- it goes
    // through the StreamOverrides channel onto the seeded registry (forum #53),
    // never through the variables block, and needs no $reference anywhere.
    bool anyDictVar = false;
    for (const auto& v : vars_)
        if (v.variable.rfind("streams.", 0) != 0) anyDictVar = true;
    // Validate every DICT-manipulated variable exists in the variables block.
    // A case whose every manipulated variable is a `streams.` target needs no
    // variables block at all.
    if (anyDictVar)
    {
        if (!flowsheetDict_->found("variables") || !flowsheetDict_->varsDict())
            throw std::runtime_error("DesignSpec: the case's flowsheetDict has"
                " no top-level `variables {... }` block, so $references"
                " cannot be manipulated.  Declare the manipulated variables"
                " there, e.g.  variables { A 100; }");
        auto vd = flowsheetDict_->varsDict();
        for (const auto& v : vars_)
        {
            if (v.variable.rfind("streams.", 0) == 0) continue;   // channel target
            if (!vd->found(v.variable))
                throw std::runtime_error("DesignSpec: manipulated variable '"
                    + v.variable + "' is not declared in the case's"
                    " `variables {... }` block");
            if (!v.complement.empty())
            {
                if (!vd->found(v.complement))
                    throw std::runtime_error("DesignSpec: the complement '"
                        + v.complement + "' of '" + v.variable + "' is not"
                        " declared in the case's `variables {... }` block");
                const scalar sum = vd->lookupScalar(v.variable)
                                 + vd->lookupScalar(v.complement);
                if (std::abs(sum - 1.0) > 1.0e-9)
                    throw std::runtime_error("DesignSpec: the case's " + v.variable
                        + " + " + v.complement + " = " + std::to_string(sum)
                        + ", not 1: a run without the driver would split on"
                        " fractions the driver never writes");
            }
        }
    }

    //  C435: the start of every variable, and where it came from.
    std::vector<std::string> startNote(n);
    for (std::size_t i = 0; i < n; ++i)
    {
        auto& v = vars_[i];
        std::ostringstream o; o << std::scientific << std::setprecision(6);
        if (v.variable.rfind("streams.", 0) == 0)
        {
            if (!v.hasInitial)
                throw std::runtime_error("DesignSpec: variable '" + v.variable
                    + "' is a stream-state channel, which has no value in"
                    " the case's dictionaries to start from: declare"
                    " `initial` for it.");
            o << "outerDict initial";
        }
        else
        {
            const scalar cv = flowsheetDict_->varsDict()
                                  ->lookupScalar(v.variable);
            if (!v.hasInitial) { v.initial = cv; o << "case value"; }
            else if (std::abs(cv - v.initial)
                     <= 1e-12 * std::max(std::abs(cv), std::abs(v.initial)))
                o << "outerDict initial (equals the case value)";
            else
                o << "outerDict initial (the case holds " << cv << ")";
            if (v.initial < v.lo || v.initial > v.hi)
                throw std::runtime_error("DesignSpec: the start of '"
                    + v.variable + "' (" + o.str() + ", "
                    + std::to_string(v.initial) + ") is outside [min,max]");
        }
        startNote[i] = o.str();
    }

    std::cout << "\n=========================  Design Specification  =====================\n"
              << "  Equations / unknowns: " << n << "\n"
              << "  Manipulate (case-level $variables):\n";
    for (std::size_t i = 0; i < n; ++i)
        std::cout << "    [" << i << "]  $" << vars_[i].variable
                  << "  x0 = " << std::scientific << std::setprecision(4)
                  << vars_[i].initial
                  << "   in [" << vars_[i].lo << ", " << vars_[i].hi << "]"
                  << "   start: " << startNote[i] << "\n";
    std::cout << "  Targets:\n";
    for (std::size_t j = 0; j < n; ++j)
    {
        const auto& tg = targets_[j];
        std::cout << "    [" << j << "]  ";
        if (tg.kind == Target::Kind::Value)
            std::cout << tg.path << "  ->  "
                      << std::scientific << std::setprecision(6)
                      << tg.value
                      << "   (tol " << tg.tol << ")\n";
        else if (tg.kind == Target::Kind::LargestOf)
        {
            std::cout << "the LARGEST of (";
            for (const auto& p : tg.paths) std::cout << " " << p;
            std::cout << " )  ->  " << std::scientific << std::setprecision(6)
                      << tg.value << "   (tol " << tg.tol << ")\n";
        }
        else
            std::cout << tg.lhs << "  ==  " << tg.rhs
                      << "   (tol " << std::scientific
                      << std::setprecision(6) << tg.tol << ")\n";
    }
    std::cout << "  Newton-ND options: maxIter=" << maxIter_
              << "  tolF=" << tolF_ << "  fdStep=" << fdStep_ << "\n"
              << "=======================================================================\n\n";

    std::ofstream csv(reportFile_);
    if (!csv)
        throw std::runtime_error("DesignSpec: cannot open '" + reportFile_
            + "' for writing");
    csv << "iter";
    for (std::size_t i = 0; i < n; ++i) csv << ",$" << vars_[i].variable;
    for (std::size_t j = 0; j < n; ++j) csv << ",F" << j;
    csv << ",normF,alpha\n";

    int evalCounter = 0;
    //  The last CONVERGED evaluation, kept with the point it was taken at.
    //  The Newton's accepted point is almost always the last one it
    //  evaluated, and the inputs are a function of x alone
    //  (applyVariables_), so the "replay at the design point" below re-solved
    //  a flowsheet whose answer was already in hand: on swro01 one full
    //  recycle (27 Wegstein iterations, about 80 s) of a run's seven.
    std::optional<sVector>          lastX;
    std::optional<SimulationResult> lastResult;
    auto residual = [&](const sVector& x) -> sVector
    {
        ++evalCounter;
        auto clone = Dictionary::fromFile(flowsheetDict_->sourceName());
        StreamOverrides ov;
        applyVariables_(x, *clone, ov);
        SimulationResult r = simulator_(clone, ov);
        lastX.reset();  lastResult.reset();
        //  A target is never read off an unconverged simulation (DEV.md 4c
        //  C186, docs/design/a-tear-has-a-pressure.md): the residual of the
        //  design problem would be the last iterate's, and Newton would
        //  "solve" it.  Named with the coordinates; the Newton's own handling
        //  of a throwing residual then stops it, announced.
        if (const std::string why = simulationFailure(r); !why.empty())
        {
            std::ostringstream pt;
            pt << std::setprecision(8);
            for (std::size_t i = 0; i < n; ++i)
                pt << (i ? ", " : "") << "$" << vars_[i].variable << " = "
                   << std::clamp(x[i], vars_[i].lo, vars_[i].hi);
            throw InfeasibleTrial("DesignSpec: evaluation "
                + std::to_string(evalCounter) + " FAILED at (" + pt.str()
                + ") -- " + why);
        }
        lastX = x;  lastResult = r;
        sVector F(n, 0.0);
        for (std::size_t j = 0; j < n; ++j)
        {
            const auto& tg = targets_[j];
            if (tg.kind == Target::Kind::Value)
            {
                const scalar resp = extractResponse(r, tg.path, "DesignSpec");
                F[j] = (resp - tg.value) / tg.tol;
            }
            else if (tg.kind == Target::Kind::LargestOf)
                F[j] = (largestOf(r, tg).value - tg.value) / tg.tol;
            else
            {
                const scalar a = extractResponse(r, tg.lhs, "DesignSpec");
                const scalar b = extractResponse(r, tg.rhs, "DesignSpec");
                F[j] = (a - b) / tg.tol;
            }
        }
        return F;
    };

    std::cout << "  it   |F|_2          ";
    for (std::size_t i = 0; i < n; ++i)
        // signed arithmetic: a long name (streams.steamIn.F) underflowed the
        // size_t subtraction and asked for a 2^64-space pad.
        std::cout << "$" << vars_[i].variable
                  << std::string(static_cast<std::size_t>(std::max<long>(
                         1, 15 - static_cast<long>(vars_[i].variable.size()) - 1)), ' ');
    std::cout << "\n  -----------------------";
    for (std::size_t i = 0; i < n; ++i) std::cout << "----------------";
    std::cout << "\n";

    solver::NDOptions opts;
    opts.tolerance    = tolF_;
    opts.maxIter      = maxIter_;
    opts.fdStep       = fdStep_;
    opts.backtracking = true;
    opts.onIter = [&](const solver::NDTrace& tr)
    {
        //  The backtracking factor is printed with the step it scaled
        //  (2026-09-27, DEV.md §5 A3): newtonND hands it to every trace and
        //  this printer dropped it, so a step the line search cut to 1/64
        //  read exactly like a full Newton step.  A solver aid reports aloud.
        std::cout << "  " << std::setw(3) << tr.iteration
                  << "  " << std::scientific << std::setprecision(4)
                  << tr.normF;
        for (std::size_t i = 0; i < tr.x.size(); ++i)
            std::cout << "  " << std::scientific << std::setprecision(6)
                      << std::setw(14) << tr.x[i];
        {   // own stream: the console's format state stays as it was
            std::ostringstream a; a << tr.alpha;
            std::cout << "  alpha " << a.str() << "\n";
        }
        csv << tr.iteration;
        for (std::size_t i = 0; i < tr.x.size(); ++i) csv << "," << tr.x[i];
        for (std::size_t j = 0; j < tr.F.size(); ++j) csv << "," << tr.F[j];
        csv << "," << tr.normF << "," << tr.alpha << "\n";
    };

    sVector x0(n, 0.0);
    for (std::size_t i = 0; i < n; ++i) x0[i] = vars_[i].initial;

    auto R = solver::newtonND(residual, x0, opts);

    std::cout << "\n=========================  DesignSpec Result  =========================\n"
              << "  status:        " << (R.converged ? "CONVERGED" : "NOT converged") << "\n"
              << "  iterations:    " << R.iterations
              << "   evaluations: " << evalCounter << "\n"
              << "  ||F||_2:       " << std::scientific << std::setprecision(6)
              << R.residual << "\n"
              << "  solution:\n";
    for (std::size_t i = 0; i < n; ++i)
        std::cout << "    $" << vars_[i].variable << " = "
                  << std::fixed << std::setprecision(6) << R.x[i] << "\n";
    std::cout << "  history:       " << reportFile_
              << "\n=======================================================================\n";

    csv.close();

    //  The design point's result: the last evaluation when it was taken at
    //  exactly R.x (bit-equal; the same inputs give the same run), else a
    //  replay (a Newton that restored an earlier best iterate).
    SimulationResult finalResult;
    if (lastX && lastResult && *lastX == R.x)
    {
        std::cout << "\n[design point = evaluation " << evalCounter
                  << ", its result reused; no replay]\n";
        finalResult = std::move(*lastResult);
    }
    else
    {
        std::cout << "\n[replaying simulator at design point]\n";
        auto clone = Dictionary::fromFile(flowsheetDict_->sourceName());
        StreamOverrides ov;
        applyVariables_(R.x, *clone, ov);
        finalResult = simulator_(clone, ov);
    }
    if (const std::string why = simulationFailure(finalResult); !why.empty())
        throw std::runtime_error("DesignSpec: the replay at the design point"
            " FAILED -- " + why + ".  The design point is not reported.");
    //  A largest-of target says WHICH quantity it found largest at the
    //  design point -- the author did not name it, so the run does -- and
    //  whether a second one sits within the target's tolerance of it (a
    //  kink at the answer: the two share the bound).
    for (const auto& tg : targets_)
    {
        if (tg.kind != Target::Kind::LargestOf) continue;
        const Largest L = largestOf(finalResult, tg);
        std::ostringstream os;
        os << std::setprecision(6) << "largestOf: at the design point"
              " the largest is " << L.path << " = " << L.value << " (target "
           << tg.value << ", tol " << tg.tol << "); the others:";
        for (std::size_t k = 0; k < tg.paths.size(); ++k)
            if (tg.paths[k] != L.path)
                os << " " << tg.paths[k] << " = "
                   << extractResponse(finalResult, tg.paths[k], "DesignSpec");
        if (!L.tiedWith.empty())
            os << ".  " << L.tiedWith << " is within the tolerance of it: the"
                  " two share the bound, and the answer sits on the kink of"
                  " max()";
        std::cout << "[designSpec] " << os.str() << "\n";
        AdvisoryLog::instance().add("model", "info", "designSpec", os.str());
    }
    //  THE POST-PROCESSING CHAIN RUNS ON THE REPRESENTATIVE PASS (2026-09-26,
    //  taken on a stated default -- DEV.md 4c C2).  Until today this driver
    //  stored `postDict_` and never read it, while the run header announced
    //  `post-processing active` and `main.cpp` wrote the design sheets from
    //  a result that had never been sized: a declared file that is neither
    //  honoured nor refused.  Mirrors `OptimizationDriver`'s replay at the
    //  optimum, in the DRIVER and not in `main.cpp`'s representative branch,
    //  because that driver has already run its chain on `finalResult` when
    //  `main.cpp` sees it and would run it twice.  The design point is the
    //  answer the run is about, so it is the pass a size and a cost belong
    //  to; the passes before it are the Newton's path, not the answer.
    if (postDict_)
    {
        auto chain = PostProcessor::buildChain(postDict_);
        for (auto& pp : chain) PostProcessor::runOrThrow(*pp, finalResult);
    }
    setFinalResult(finalResult);          // expose for the reports{} chain
    //  The result block is written by main.cpp AFTER the reports{} chain has
    //  run on this pass (emitsRepresentativeJson() == false, OuterDriver.H):
    //  emitting it here put the plant-boundary first law out of the golden's
    //  reach.

    return R.converged ? 0 : 1;
}

} // namespace Choupo
