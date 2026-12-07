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
    OptimizationDriverIP.cpp

Description
    The interior-point back-end of the process optimiser (`method
    interiorPoint;` in system/outerDict; opt-in).  The case's bounded,
    constrained optimisation

        min f(x)   s.t.   h(x) = 0,   g(x) <= 0,   lo <= x <= hi

    is handed to Choupo-IP (solver/ip/InteriorPoint.H: the primal-dual
    interior-point filter line search of Wachter & Biegler, Math. Prog. 106
    (2006) 25-57, Algorithm A), the solver the Gibbs reactor's `model
    interiorPoint` already uses.  Theory Guide sec:outer-interior-point.

    WHAT THE ADAPTER SUPPLIES (OuterNLP below, a solver::NLPProblem):
      responses   one simulator pass per point: OptimizationDriver::
                  evaluateResponses, the evaluator of the SQP back-end (same
                  refusals, same closure guard), cached by point because the
                  solver asks for f and c separately.
      gradients   solver::fdResponseGradients (SQP.H): THE fixed-step finite
                  differences of the SQP back-end, forward or central
                  (`fdMode`), step `fdStep`; next to a bound the side outside
                  the box is not evaluated.  `fdMode auto` is refused: its
                  state lives inside the SQP loop.
      Hessian     Choupo-IP asks for the Hessian of the Lagrangian; its own
                  default (differences of the gradient) would difference a
                  finite difference, at 2n(n+1) simulations per iteration.
                  The adapter gives instead a DAMPED BFGS approximation
                  (Powell 1978; Nocedal & Wright 2006, Procedure 18.2), kept
                  positive definite, first scaled by y'y / y's (N&W eq. 6.20),
                  updated once per iterate from the gradients it already has:
                  no extra simulation.  In the restoration phase (objective
                  weight 0) it gives zero: the constraints' curvature is
                  neglected there and the solver's inertia correction
                  regularises the step.  Both are announced in the run.

    The variables are scaled as in the SQP back-end (xs = x / s, printed).
\*---------------------------------------------------------------------------*/

#include "OptimizationDriver.H"
#include "ResponseExtractor.H"
#include "postProcessing/PostProcessor.H"
#include "result/ResultEmitter.H"
#include "solver/SQP.H"
#include "solver/ip/InteriorPoint.H"
#include "streams/StreamOverrides.H"

#include <algorithm>
#include <cmath>
#include <deque>
#include <fstream>
#include <functional>
#include <memory>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <stdexcept>

namespace Choupo {

namespace {

class OuterNLP : public solver::NLPProblem
{
public:
    struct Derivatives
    {
        sVector x;                      //- the point (clipped to the box)
        sVector gradF;
        std::vector<sVector> J;         //- nEq rows of h, then nIneq rows of g
    };
    struct Iterate { sVector x; solver::SQPResponse r; };

    OuterNLP(solver::SQPEvaluator eval, sVector x0, sVector lo, sVector hi,
             std::size_t nEq, std::size_t nIneq, scalar fdStep, bool central,
             std::vector<std::string> varNames, std::vector<std::string> rowNames)
      : eval_(std::move(eval)), x0_(std::move(x0)), lo_(std::move(lo)), hi_(std::move(hi)),
        nEq_(nEq), nIneq_(nIneq), fdStep_(fdStep), central_(central),
        varNames_(std::move(varNames)), rowNames_(std::move(rowNames)),
        B_(x0_.size(), sVector(x0_.size(), 0.0))
    {
        for (std::size_t i = 0; i < x0_.size(); ++i) B_[i][i] = 1.0;
    }

    std::string name() const override { return "process optimisation"; }
    std::size_t numVariables() const override { return x0_.size(); }
    std::size_t numConstraints() const override { return nEq_ + nIneq_; }
    void variableBounds(sVector& xL, sVector& xU) const override { xL = lo_; xU = hi_; }
    void constraintBounds(sVector& cL, sVector& cU) const override
    {
        cL.assign(nEq_ + nIneq_, 0.0);
        cU.assign(nEq_ + nIneq_, 0.0);
        for (std::size_t q = 0; q < nIneq_; ++q) cL[nEq_ + q] = -solver::kInf;
    }
    sVector startingPoint() const override { return x0_; }

    bool objective(const sVector& x, scalar& f) const override
    {
        const solver::SQPResponse& r = at(clip(x));
        if (!solver::usableResponse(r, nEq_, nIneq_)) return false;
        f = r.f;
        return true;
    }
    bool constraints(const sVector& x, sVector& c) const override
    {
        const solver::SQPResponse& r = at(clip(x));
        if (!solver::usableResponse(r, nEq_, nIneq_)) return false;
        c = r.h;
        c.insert(c.end(), r.g.begin(), r.g.end());
        return true;
    }
    bool objectiveGradient(const sVector& x, sVector& g) const override
    {
        const Derivatives* d = derivatives(clip(x));
        if (!d) return false;
        g = d->gradF;
        return true;
    }
    bool constraintJacobian(const sVector& x, solver::DenseMatrix& J) const override
    {
        const Derivatives* d = derivatives(clip(x));
        if (!d) return false;
        J = d->J;
        return true;
    }

    //  Damped BFGS of the Lagrangian  sigma f + lambda' c  (file header).
    bool hessianLagrangian(const sVector& x, scalar sigma, const sVector& lambda,
                           solver::DenseMatrix& W) const override
    {
        const std::size_t n = x0_.size();
        if (sigma == 0.0)                       //- the restoration phase
        {
            W.assign(n, sVector(n, 0.0));
            return true;
        }
        const sVector xc = clip(x);
        const Derivatives* dp = derivatives(xc);
        if (!dp) return false;
        const Derivatives d = *dp;              //- a copy: the cache may move
        iterates_.push_back({xc, at(xc)});

        auto gradL = [&](const Derivatives& D)
        {
            sVector g(n);
            for (std::size_t i = 0; i < n; ++i) g[i] = sigma * D.gradF[i];
            for (std::size_t j = 0; j < D.J.size() && j < lambda.size(); ++j)
                for (std::size_t i = 0; i < n; ++i) g[i] += lambda[j] * D.J[j][i];
            return g;
        };
        auto dot = [](const sVector& a, const sVector& b)
        { scalar v = 0.0; for (std::size_t i = 0; i < a.size(); ++i) v += a[i] * b[i]; return v; };
        auto times = [&](const sVector& v)
        {
            sVector r(n, 0.0);
            for (std::size_t i = 0; i < n; ++i) r[i] = dot(B_[i], v);
            return r;
        };

        if (hasPrev_)
        {
            sVector s(n), y(n);
            const sVector g1 = gradL(d), g0 = gradL(prev_);
            for (std::size_t i = 0; i < n; ++i) { s[i] = d.x[i] - prev_.x[i]; y[i] = g1[i] - g0[i]; }
            const scalar ss = dot(s, s);
            if (ss > 0.0)
            {
                scalar sy = dot(s, y);
                if (!scaled_ && sy > 0.0)       //- N&W eq. 6.20, once, before the first update
                {
                    const scalar gamma = dot(y, y) / sy;
                    for (std::size_t i = 0; i < n; ++i)
                        for (std::size_t k = 0; k < n; ++k) B_[i][k] = (i == k) ? gamma : 0.0;
                    scaled_ = true;
                }
                const sVector Bs = times(s);
                const scalar sBs = dot(s, Bs);
                const scalar theta = (sy >= 0.2 * sBs) ? 1.0 : 0.8 * sBs / (sBs - sy);
                sVector r(n);
                for (std::size_t i = 0; i < n; ++i) r[i] = theta * y[i] + (1.0 - theta) * Bs[i];
                const scalar sr = dot(s, r);
                if (sBs > 0.0 && sr > 1.0e-12 * std::sqrt(ss * dot(r, r)) && std::isfinite(sr))
                {
                    for (std::size_t i = 0; i < n; ++i)
                        for (std::size_t k = 0; k < n; ++k)
                            B_[i][k] += r[i] * r[k] / sr - Bs[i] * Bs[k] / sBs;
                    ++bfgsUpdates_;
                    if (theta < 1.0) ++bfgsDamped_;
                }
                else ++bfgsSkipped_;
            }
        }
        prev_ = d;
        hasPrev_ = true;
        W = B_;
        return true;
    }
    bool hasExactHessian() const override { return true; }   //- "supplied by the problem"
    std::string hessianKind() const override
    {
        return "damped BFGS approximation (Powell 1978), from finite-difference gradients; no extra"
               " simulation; zero in the restoration phase";
    }

    std::string variableName(std::size_t i) const override { return varNames_[i]; }
    std::string constraintName(std::size_t j) const override { return rowNames_[j]; }

    //  What the run announces.
    int gradientPasses() const { return gradientPasses_; }
    int fdOneSided() const { return fdOneSided_; }
    int bfgsUpdates() const { return bfgsUpdates_; }
    int bfgsDamped() const { return bfgsDamped_; }
    int bfgsSkipped() const { return bfgsSkipped_; }
    const std::string& fdFailure() const { return fdFailure_; }
    const std::vector<Iterate>& iterates() const { return iterates_; }
    const solver::SQPResponse& responseAt(const sVector& x) const { return at(clip(x)); }
    //  C587 S-A5: the perturbed points of one gradient go out as one list.
    void setBlock(solver::SQPBlockEvaluator b) { block_ = std::move(b); }

private:
    sVector clip(const sVector& x) const
    {
        sVector c = x;
        for (std::size_t i = 0; i < c.size(); ++i) c[i] = std::min(hi_[i], std::max(lo_[i], c[i]));
        return c;
    }
    //  One simulation per distinct point: the solver asks for f(x) and c(x)
    //  separately, and the differences revisit the base point.
    const solver::SQPResponse& at(const sVector& xc) const
    {
        for (const auto& e : cache_)
            if (e.first == xc) return e.second;
        cache_.emplace_back(xc, eval_(xc));
        if (cache_.size() > 64) cache_.pop_front();
        return cache_.back().second;
    }
    const Derivatives* derivatives(const sVector& xc) const
    {
        for (const auto& d : derivs_)
            if (d.x == xc) return &d;
        const solver::SQPResponse base = at(xc);
        if (!solver::usableResponse(base, nEq_, nIneq_)) return nullptr;
        Derivatives d;
        d.x = xc;
        std::vector<sVector> Jh, Jg;
        std::string note;
        const sVector typX(xc.size(), 1.0);
        ++gradientPasses_;
        const solver::SQPEvaluator E = [this](const sVector& p) { return at(p); };
        if (!solver::fdResponseGradients(E, xc, base, nEq_, nIneq_, fdStep_, central_, typX,
                                         d.gradF, Jh, Jg, fdOneSided_, note, fdFailure_, &lo_, &hi_,
                                         block_ ? &block_ : nullptr))
            return nullptr;
        if (!note.empty()) std::cout << "      -- fd: " << note << "\n";
        d.J = Jh;
        d.J.insert(d.J.end(), Jg.begin(), Jg.end());
        derivs_.push_back(std::move(d));
        if (derivs_.size() > 8) derivs_.pop_front();
        return &derivs_.back();
    }

    solver::SQPEvaluator eval_;
    solver::SQPBlockEvaluator block_;
    sVector x0_, lo_, hi_;
    std::size_t nEq_, nIneq_;
    scalar fdStep_;
    bool central_;
    std::vector<std::string> varNames_, rowNames_;

    mutable std::deque<std::pair<sVector, solver::SQPResponse>> cache_;
    mutable std::deque<Derivatives> derivs_;
    mutable std::vector<Iterate> iterates_;
    mutable solver::DenseMatrix B_;
    mutable Derivatives prev_;
    mutable bool hasPrev_ = false, scaled_ = false;
    mutable int gradientPasses_ = 0, fdOneSided_ = 0;
    mutable int bfgsUpdates_ = 0, bfgsDamped_ = 0, bfgsSkipped_ = 0;
    mutable std::string fdFailure_;
};

} // anonymous namespace

void OptimizationDriver::replayAtOptimum(const std::vector<scalar>& xUser, bool needPost,
                                         const std::string& method)
{
    std::cout << "\n[replaying simulator at optimum]\n";
    auto clone = Dictionary::fromFile(flowsheetDict_->sourceName());
    StreamOverrides ov;
    for (const auto& [fp, fv] : fixedVars_)
        if (fp.rfind("streams.", 0) == 0)
             ov.set(StreamOverrides::fromDictPath(fp), fv);
        else clone->setScalarAtPath(fp, fv);
    for (std::size_t i = 0; i < vars_.size(); ++i)
        if (vars_[i].path.rfind("streams.", 0) == 0)
            ov.set(StreamOverrides::fromDictPath(vars_[i].path), xUser[i]);
        else
            clone->setScalarAtPath(vars_[i].path, xUser[i]);
    auto finalResult = simulator_(clone, ov);
    if (const std::string why = simulationFailure(finalResult); !why.empty())
        throw std::runtime_error("OptimizationDriver(" + method + "): the replay at the"
            " optimum FAILED -- " + why + " -- although the evaluation at"
            " this point was accepted; the simulation is not reproducible"
            " here and no result is published");
    if (needPost)
    {
        auto chain = PostProcessor::buildChain(postDict_);
        for (auto& pp : chain) PostProcessor::runOrThrow(*pp, finalResult);
    }
    checkReplayClosure(finalResult);
    setFinalResult(finalResult);
    if (emitJson_) emitResultJson(std::cout, finalResult);
}

int OptimizationDriver::runInteriorPoint()
{
    const bool costNeedsPost = (objKind_ == Kind::Cost || objKind_ == Kind::CostTotal);
    if (costNeedsPost && !postDict_)
        throw std::runtime_error("OptimizationDriver: objective requires a"
            " post-processing chain, but the case has no system/postDict");
    const bool needPost = costNeedsPost || (postDict_ != nullptr);

    const std::size_t n = vars_.size();

    //  Rows in the SQP back-end's sign convention (evaluateResponses):
    //    atMost  rhs :  g = resp - rhs          <= 0
    //    atLeast rhs :  g = rhs  - resp         <= 0
    //    equals  rhs :  h = (resp - rhs) / tol  == 0
    std::vector<std::size_t> eqIdx, ineqIdx;
    for (std::size_t k = 0; k < constraints_.size(); ++k)
    {
        if (constraints_[k].op == Constraint::Op::Equals) eqIdx.push_back(k);
        else                                              ineqIdx.push_back(k);
    }
    const std::size_t nEq = eqIdx.size(), nIneq = ineqIdx.size();

    std::ofstream csv(reportFile_);
    if (!csv)
        throw std::runtime_error("OptimizationDriver: cannot open '"
            + reportFile_ + "' for writing");

    std::cout << "\n====================  Optimisation (interior point)  ===============\n"
              << "  method:        interiorPoint  (Choupo-IP: primal-dual interior point,\n"
              << "                       filter line search -- Wachter & Biegler 2006,\n"
              << "                       Algorithm A; the bounds are a logarithmic barrier)\n"
              << "  variables:     " << n << "\n";
    for (const auto& v : vars_)
        std::cout << "    " << v.path
                  << "   range [" << v.lo << ", " << v.hi << "]"
                  << "   initial " << v.x0
                  << "   start: " << v.x0Source << "\n";
    std::cout << "  objective:     '" << objPath_ << "'   "
              << (objSense_ == Sense::Minimise ? "minimise" : "maximise") << "\n"
              << "  constraints:   " << constraints_.size()
              << "  (" << nEq << " equality, " << nIneq << " inequality -> slacks)\n";
    for (const auto& c : constraints_)
    {
        const char* op = (c.op == Constraint::Op::AtMost)  ? "<="
                       : (c.op == Constraint::Op::AtLeast) ? ">="
                                                           : "==";
        std::cout << "    " << c.path << "  " << op << "  "
                  << std::scientific << std::setprecision(6) << c.rhs << "\n";
    }
    std::cout << "  fd gradients:  " << (fdCentral_ ? "central (2n simulations per gradient)"
                                                    : "forward (n simulations per gradient)")
              << "   step " << fdStep_
              << "   (the SQP back-end's differences; a side outside the box is not evaluated)\n"
              << "  Hessian:       damped BFGS of the Lagrangian from those gradients"
                 " (no extra simulation)\n"
              << "  tolerance:     KKT error E_0 <= " << ipTol_ << "  (options.ipTol)\n"
              << "  maxIter:       " << maxIter_ << "\n"
              << "  history file:  " << reportFile_ << "\n"
              << "====================================================================\n";

    //  Variable scaling, as in the SQP back-end (xs = x / s; announced).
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

    std::string lastCause;
    sVector x0(n), lo(n), hi(n);
    std::vector<std::string> varNames, rowNames;
    for (std::size_t i = 0; i < n; ++i)
    {
        x0[i] = vars_[i].x0 / s[i];
        lo[i] = vars_[i].lo / s[i];
        hi[i] = vars_[i].hi / s[i];
        varNames.push_back(vars_[i].path + "/s");
    }
    for (std::size_t e : eqIdx)   rowNames.push_back(constraints_[e].path);
    for (std::size_t q : ineqIdx) rowNames.push_back(constraints_[q].path);

    //  C587 S-A5: with `evaluationBlock` / `threads` every simulation of the
    //  run is a forked child's; a gradient's perturbed points go out as one block.
    std::unique_ptr<EvaluationPool> pool;
    if (madsPool_) pool = makeOuterPool("interiorPoint", fdCentral_ ? 2 * n : n);

    OuterNLP nlp([&](const sVector& xs)
                 {
                     if (pool)
                         return evaluateResponsesPooled(*pool, {xs}, s, eqIdx, ineqIdx,
                                                        needPost, lastCause)[0];
                     return evaluateResponses(xs, s, eqIdx, ineqIdx, needPost, lastCause);
                 },
                 x0, lo, hi, nEq, nIneq, fdStep_, fdCentral_, varNames, rowNames);
    if (pool)
        nlp.setBlock([&](const std::vector<sVector>& pts)
                     { return evaluateResponsesPooled(*pool, pts, s, eqIdx, ineqIdx,
                                                      needPost, lastCause); });

    //  The start must be evaluable (the SQP back-end's refusal).
    if (!solver::usableResponse(nlp.responseAt(x0), nEq, nIneq))
        throw std::runtime_error("OptimizationDriver(interiorPoint): the model could not"
            " be evaluated at the initial point (" + lastCause + "); fix `initial` in the"
            " variables block, or raise `recycleMaxIter` / loosen `recycleTol` in"
            " system/solverDict where the flowsheet's recycle stops at its cap.");

    solver::IPOptions ipo;
    ipo.par.tol = ipTol_;
    ipo.par.maxIterations = static_cast<std::size_t>(std::max(1, maxIter_));
    ipo.log = &std::cout;
    //  The optimizer's header prints plain numbers: give it a clean format
    //  (the silenced simulator runs share std::cout's flags).
    std::cout << std::defaultfloat << std::setprecision(6) << "\n";
    const solver::IPResult R = solver::InteriorPoint::solve(nlp, ipo);

    auto sensed = [&](scalar f) { return (objSense_ == Sense::Maximise) ? -f : f; };
    //  A row's response in the user's terms (un-flips the sign convention).
    auto userValue = [&](const solver::SQPResponse& r, std::size_t k) -> scalar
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

    //  History: the iterate of each interior-point iteration, then the point
    //  returned.
    const solver::SQPResponse rBest = nlp.responseAt(R.x);
    const bool bestUsable = solver::usableResponse(rBest, nEq, nIneq);
    csv << "iter,f";
    for (const auto& v : vars_) csv << "," << v.path;
    for (const auto& c : constraints_) csv << ",g[" << c.path << "]";
    csv << "\n";
    auto csvRow = [&](std::size_t it, const sVector& x, const solver::SQPResponse& r)
    {
        csv << it << "," << sensed(r.f);
        for (std::size_t i = 0; i < n; ++i) csv << "," << x[i] * s[i];
        for (std::size_t k = 0; k < constraints_.size(); ++k) csv << "," << userValue(r, k);
        csv << "\n";
    };
    for (std::size_t it = 0; it < nlp.iterates().size(); ++it)
        csvRow(it, nlp.iterates()[it].x, nlp.iterates()[it].r);
    if (bestUsable) csvRow(nlp.iterates().size(), R.x, rBest);
    csv.close();

    const bool converged = R.converged() && bestUsable;
    const scalar muExit = R.trace.rows.empty() ? ipo.par.mu0 : R.trace.rows.back().mu;

    std::cout << "\n====================  Optimum (interior point)  ====================\n"
              << "  status:        " << (converged ? "CONVERGED" : "stopped")
              << "  (" << solver::statusName(R.status) << ": " << R.message << ")\n"
              << "  iterations:    " << R.iterations
              << "   simulator runs: " << ledger_.total
              << "   gradients: " << nlp.gradientPasses() << "\n";
    if (ledger_.failed() > 0)
        std::cout << "  failed evaluations: " << ledger_.failed() << " of "
                  << ledger_.total << "  (" << ledger_.byCause()
                  << ") -- each named above with its point; none entered"
                     " the objective or a constraint\n";
    if (nlp.fdOneSided() > 0)
        std::cout << "  FD fallbacks:  " << nlp.fdOneSided()
                  << " one-sided difference(s): the other side was outside the box"
                     " or its simulation FAILED (see the fd notes)\n";
    if (!nlp.fdFailure().empty())
        std::cout << "  FD failure:    " << nlp.fdFailure() << "\n";
    std::cout << "  barrier:       mu = " << std::scientific << std::setprecision(3) << muExit
              << " at exit;  KKT error E_0 (scaled) = " << R.kktError
              << "  (tol " << ipTol_ << ");  constraint violation = "
              << R.constraintViolation << "\n"
              << "  Hessian:       damped BFGS, " << nlp.bfgsUpdates() << " update(s), "
              << nlp.bfgsDamped() << " damped, " << nlp.bfgsSkipped() << " skipped;  "
              << R.inertiaCorrections << " inertia correction(s), "
              << R.restorations << " restoration(s)\n"
              << "  best objective:" << std::setprecision(6) << "  "
              << (bestUsable ? sensed(rBest.f) : sensed(R.objective)) << "\n"
              << "  best variables:\n";
    for (std::size_t i = 0; i < n; ++i)
        std::cout << "    " << vars_[i].path << " = "
                  << std::fixed << std::setprecision(6) << R.x[i] * s[i] << "\n";

    //  Active bounds: an interior-point iterate stops a distance ~ mu / z
    //  inside an active bound, so "active" is "within 1e-3 of the range AND a
    //  multiplier above 1e-6"; the shadow price is in the user's units.
    std::cout << "  active bounds (the objective improves by z per unit the bound is relaxed):\n";
    bool anyBound = false;
    for (std::size_t i = 0; i < n && i < R.zLower.size(); ++i)
    {
        const scalar x = R.x[i] * s[i], range = vars_[i].hi - vars_[i].lo;
        const bool atLo = (x - vars_[i].lo) <= 1.0e-3 * range && R.zLower[i] > 1.0e-6;
        const bool atHi = (vars_[i].hi - x) <= 1.0e-3 * range && R.zUpper[i] > 1.0e-6;
        if (!atLo && !atHi) continue;
        anyBound = true;
        std::cout << "    " << vars_[i].path << (atLo ? "  at its MINIMUM " : "  at its MAXIMUM ")
                  << std::scientific << std::setprecision(6) << (atLo ? vars_[i].lo : vars_[i].hi)
                  << "   z = " << std::setprecision(4)
                  << (atLo ? R.zLower[i] : R.zUpper[i]) / s[i] << "\n";
    }
    if (!anyBound) std::cout << "    none\n";

    std::cout << "  Lagrange multipliers (shadow prices):\n";
    for (std::size_t e = 0; e < nEq && e < R.lambda.size(); ++e)
        std::cout << "    " << constraints_[eqIdx[e]].path << "  (equality)    lambda = "
                  << std::scientific << std::setprecision(4) << R.lambda[e] << "\n";
    for (std::size_t q = 0; q < nIneq && nEq + q < R.lambda.size(); ++q)
    {
        const auto& c = constraints_[ineqIdx[q]];
        const scalar lam = R.lambda[nEq + q];
        const bool active = bestUsable && lam > 1.0e-6
                         && std::abs(rBest.g[q]) <= 1.0e-3 * std::max(1.0, std::abs(c.rhs));
        std::cout << "    " << c.path << "  (inequality)  lambda = "
                  << std::scientific << std::setprecision(4) << lam;
        if (bestUsable) std::cout << "   value " << userValue(rBest, ineqIdx[q]);
        std::cout << (active ? "   <- ACTIVE" : "") << "\n";
    }
    std::cout << "  (an inactive row keeps a multiplier of the order of mu / slack: the barrier's"
                 " own residue, not a price)\n";
    if (!converged)
        std::cout << "  *** This point is NOT a certified optimum: " << R.message << " ***\n";
    for (const std::string& row : R.infeasibleRows)
        std::cout << "    violated: " << row << "\n";
    std::cout << "  CAVEAT: the optimum is only as valid as the model at that point.  The optimiser"
                 " moved the case to a state its author did not run; the replay below is that"
                 " state's own run, and every validity window its models declare (property"
                 " correlations, parameter ranges, unit-model limits) is checked there and"
                 " reported under EXTRAPOLATIONS AND VALIDITY when one is left.\n"
              << "  history:       " << reportFile_
              << "\n====================================================================\n";

    lastX_.assign(n, 0.0);
    for (std::size_t i = 0; i < n; ++i) lastX_[i] = R.x[i] * s[i];
    lastF_         = bestUsable ? sensed(rBest.f) : sensed(R.objective);
    lastConverged_ = converged;
    lastFeasible_  = R.constraintViolation <= 1.0e-6;

    if (pool)
        std::cerr << "[evaluation pool] interiorPoint: largest jacobianThreads seen inside a child "
                  << childJacobianThreadsMax_ << " (per-child cap " << poolChildCap_ << ")\n";
    replayAtOptimum(lastX_, needPost, "interiorPoint");
    return converged ? 0 : 1;
}

} // namespace Choupo
