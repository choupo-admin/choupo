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
Description
    `method columnRelaxation;` (C587 S-B4a): the RELAXED problem of column
    design on a ONE-UNIT case (one full-MESH distillation column, total
    condenser, specified by refluxRatio and distillateRate).  Kraemer,
    Kossack & Marquardt, Ind. Eng. Chem. Res. 48 (2009) 6749-6764,
    superstructure (a) (Fig. 2, p. 6752): the reflux R D is returned over the
    candidate stages by shares c_k (sum 1), each feed over its candidate
    stages by shares phi_{k,s} (sum 1); the case DECLARES the candidates (its
    `refluxReturn` list, each feed's `stages` list) and the shares on disk
    are the start.  The design variables are those shares plus the declared
    continuous variables (refluxRatio, distillateRate).  Rows:
      sum_k c_k = 1, sum_s phi_{k,s} = 1                 (equalities)
      sum_{t<=s} phi_{k,t} - sum_{j<=s} c_j <= 0         (each feed k, stage s:
                                     the feed below the reflux, top-down)
      the declared constraints on analytic responses.
    Solved by Choupo-IP (solver/ip/InteriorPoint.H) in two steps (Kraemer
    sec. 5.5, p. 6755): LOOSE, with the purity as declared (x_D of the
    distillate), then TIGHT from the loose answer, a distillate lower bound
    x_D,c >= p replaced by eq. 17 (p. 6754): sum_k c_k y_{k,c} >= p (y_k the
    vapour of candidate stage k), its upper bound mirrored.

    ONE column solve per trial, from the case's own seed (no warm start in
    the relaxed steps: the warm-start fallback that could change branch
    (DistillationColumn.cpp:1652-1657) cannot occur).  Gradients from the
    column's analytic view (ColumnAnalytic, recorded as a value by
    analytic::designRecording): d outlet / d design = G_s dState + G_design,
    the share columns of J_design in closed form, the State block
    differenced (ColumnAnalytic.H).  A trial whose column does not
    converge, or whose view refuses its regime (two liquids on a stage, a
    homotopy not at its end), is a FAILED evaluation, said on its line.
    Hessian: the damped BFGS of solver/ip/DampedBFGS.H, or with `options {
    hessian rowSecant; }` one SR1 secant per curved function (RowSecant.H).

    THEN THE NEIGHBOURHOOD (C587 S-B4b, DESIGN 4.2 steps 3-6): ordinary columns
    around the relaxed answer (stage counts floor/ceil and +-1, each feed
    declared with candidate `stages (...)` +-1 in bottom numbering, inside
    those candidates; a feed on one stage -- `feedStage`, or a `feeds` entry
    with one `stage` -- stays fixed), each with (R, D)
    re-optimised by the same IP from two interior starts (A: the relaxed
    profile's wet stages, handed in memory through InternalStateIO's seed
    override; B: the unit's own seed), the table, the best row REPLAYED with
    its winning start and its fingerprint checked equal, the signed gap.
    The stage counts are evaluated outward from the relaxed one; once every
    feed position of a count is infeasible the counts below it are skipped,
    which is an assumption printed on the log (see the loop).

    The shares written into the case are renormalised to sum 1 (the column
    refuses a sum off by more than 1e-12, ColumnSpec.cpp:500); the objective
    and the rows are functions of the renormalised shares and their
    gradients carry that map's chain rule, so they are the gradients of what
    is evaluated.
\*---------------------------------------------------------------------------*/

#include "OptimizationDriver.H"
#include "ResponseExtractor.H"
#include "result/ResultEmitter.H"
#include "solver/ip/DampedBFGS.H"
#include "solver/ip/InteriorPoint.H"
#include "solver/ip/RowSecant.H"
#include "io/InternalStateIO.H"
#include "streams/StreamOverrides.H"
#include "unitOperations/analytic/ChainJacobian.H"

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <deque>
#include <fstream>
#include <functional>
#include <iomanip>
#include <iostream>
#include <limits>
#include <map>
#include <memory>
#include <sstream>
#include <stdexcept>

namespace Choupo {

scalar readObjective(const SimulationResult& r, OptimizationDriver::Kind kind,
                     const std::string& path,
                     const std::vector<OptimizationDriver::ObjTerm>& terms);   // OptimizationDriver.cpp

namespace {

//  A group of shares: the reflux (feed empty) or one feed's.
struct ShareGroup
{
    std::string feed;                        // "" = the reflux
    std::vector<std::string> dictPath;       // where each share is written
    std::vector<std::size_t> stage;          // 1-based stage of each share
    std::vector<scalar>      start;          // the case's shares
    std::size_t first = 0;                   // NLP index of the first share
    bool        variable = false;            // at least two candidates
};

//  A response the relaxed problem reads, as a function of the view's outlets and design
//  columns (ColumnAnalytic.cpp:540-582 lays the outlets out: distillate flows 0..n-1, T, P;
//  bottoms flows n+2..2n+1, T, P; Q_condenser 2n+4, Q_reboiler 2n+5; with shares
//  nStagesActive 2n+6 and y[stage k][i] at 2n+7+(k-1)n+i).
struct Resp
{
    enum Kind { Var, Outlet, Flow, Frac, Tight } kind = Outlet;
    std::string key;
    std::size_t var = 0;      // Var: index into vars_
    std::size_t row = 0;      // Outlet: index; Flow/Frac: first row of the stream
    std::size_t comp = 0;     // Frac/Tight: component
};

//  One evaluation: values and gradients in NLP coordinates.
struct Eval
{
    bool ok = false;
    std::string cause;
    scalar f = 0.0;            // minimised (sense applied)
    sVector c;                 // the NLP rows
    sVector gradF;
    std::vector<sVector> J;
    sVector resp;              // each declared constraint's response, user terms
    scalar nAct = 0.0, cond = 0.0;
    std::uint64_t fp = 0;      // the converged column, bit for bit (outlets + stage profile)
    sVector T;                 // its stage temperatures, top down
    std::size_t viewCalls = 0;
};

class ColumnNLP : public solver::NLPProblem
{
public:
    using Fn = std::function<Eval(const sVector&)>;
    ColumnNLP(Fn f, sVector x0, sVector lo, sVector hi, sVector cL, sVector cU,
              std::vector<std::string> varNames, std::vector<std::string> rowNames,
              bool rowSecant = false)
      : rowSecant_(rowSecant), f_(std::move(f)), x0_(std::move(x0)), lo_(std::move(lo)), hi_(std::move(hi)),
        cL_(std::move(cL)), cU_(std::move(cU)),
        varNames_(std::move(varNames)), rowNames_(std::move(rowNames)), bfgs_(x0_.size()),
        secant_(x0_.size()) {}

    std::string name() const override { return "relaxed column design"; }
    std::size_t numVariables() const override { return x0_.size(); }
    std::size_t numConstraints() const override { return cL_.size(); }
    void variableBounds(sVector& xL, sVector& xU) const override { xL = lo_; xU = hi_; }
    void constraintBounds(sVector& cL, sVector& cU) const override { cL = cL_; cU = cU_; }
    sVector startingPoint() const override { return x0_; }
    bool objective(const sVector& x, scalar& f) const override
    { const Eval& e = at(x); if (!e.ok) return false; f = e.f; return true; }
    bool constraints(const sVector& x, sVector& c) const override
    { const Eval& e = at(x); if (!e.ok) return false; c = e.c; return true; }
    bool objectiveGradient(const sVector& x, sVector& g) const override
    { const Eval& e = at(x); if (!e.ok) return false; g = e.gradF; return true; }
    bool constraintJacobian(const sVector& x, solver::DenseMatrix& J) const override
    { const Eval& e = at(x); if (!e.ok) return false; J = e.J; return true; }
    bool hessianLagrangian(const sVector& x, scalar sigma, const sVector& lambda,
                           solver::DenseMatrix& W) const override
    {
        const std::size_t n = x0_.size();
        if (sigma == 0.0) { W.assign(n, sVector(n, 0.0)); return true; }
        const sVector xc = clip(x);
        const Eval e = at(xc);
        if (!e.ok) return false;
        iterates_.push_back({xc, e});
        if (rowSecant_) W = secant_.update(xc, e.gradF, e.J, sigma, lambda);
        else W = bfgs_.update(xc, e.gradF, e.J, sigma, lambda);
        return true;
    }
    bool hasExactHessian() const override { return true; }
    std::string hessianKind() const override
    { return rowSecant_
          ? "sum of multiplier x one SR1 secant per row (solver/ip/RowSecant.H) from the analytic"
            " view's gradients; zero in the restoration phase"
          : "damped BFGS approximation (Powell 1978) from the analytic view's gradients;"
            " zero in the restoration phase"; }
    std::string variableName(std::size_t i) const override { return varNames_[i]; }
    std::string constraintName(std::size_t j) const override { return rowNames_[j]; }

    const Eval& at(const sVector& x) const
    {
        const sVector xc = clip(x);
        for (const auto& e : cache_) if (e.first == xc) return e.second;
        cache_.emplace_back(xc, f_(xc));
        if (cache_.size() > 64) cache_.pop_front();
        return cache_.back().second;
    }
    struct Iterate { sVector x; Eval e; };
    const std::vector<Iterate>& iterates() const { return iterates_; }
    const solver::DampedBFGS& bfgs() const { return bfgs_; }
    const solver::RowSecant& secant() const { return secant_; }
    bool rowSecant() const { return rowSecant_; }

private:
    sVector clip(const sVector& x) const
    {
        sVector c = x;
        for (std::size_t i = 0; i < c.size(); ++i) c[i] = std::min(hi_[i], std::max(lo_[i], c[i]));
        return c;
    }
    bool rowSecant_ = false;
    Fn f_;
    sVector x0_, lo_, hi_, cL_, cU_;
    std::vector<std::string> varNames_, rowNames_;
    mutable std::deque<std::pair<sVector, Eval>> cache_;
    mutable std::vector<Iterate> iterates_;
    mutable solver::DampedBFGS bfgs_;
    mutable solver::RowSecant secant_;
};

//  FNV-1a over the bytes of every double of the column's answer: its outlets (the view's
//  outlet vector) and every column of its stage profile, in the map's order.  Two runs with
//  the same fingerprint published the same column bit for bit.
std::uint64_t columnFingerprint(const sVector& outlets, const UnitProfile& p)
{
    std::uint64_t h = 1469598103934665603ULL;
    auto eat = [&](scalar v)
    {
        unsigned char b[sizeof(scalar)];
        std::memcpy(b, &v, sizeof(scalar));
        for (unsigned char c : b) { h ^= c; h *= 1099511628211ULL; }
    };
    for (scalar v : outlets) eat(v);
    for (const auto& [name, col] : p.columns)
    {
        for (char c : name) { h ^= static_cast<unsigned char>(c); h *= 1099511628211ULL; }
        for (scalar v : col) eat(v);
    }
    return h;
}

std::string afterLastDot(const std::string& p)
{
    const auto d = p.rfind('.');
    return d == std::string::npos ? p : p.substr(d + 1);
}

} // anonymous namespace

int OptimizationDriver::runColumnRelaxation()
{
    const std::string M = "OptimizationDriver(columnRelaxation): ";
    // ---- The case: one unit, a full-MESH column (refused otherwise by name) ----------------
    const auto units = flowsheetDict_->lookupDictList("units");
    if (units.size() != 1)
        throw std::runtime_error(M + "the case has " + std::to_string(units.size())
            + " units; the relaxed column design runs on a ONE-UNIT case (the column alone,"
              " C587 B.7: no other outer driver, no flowsheet around it).");
    const DictPtr u = units[0];
    const std::string uname = u->lookupWord("name");
    if (u->lookupWordOrDefault("type", "") != "distillationColumn"
        || u->lookupWordOrDefault("model", "") != "fullMESH")
        throw std::runtime_error(M + "unit '" + uname + "' must be `type distillationColumn;"
            " model fullMESH;` (the analytic view the gradients come from describes the full"
            " MESH only, ColumnAnalytic.H).");
    if (postDict_)
        throw std::runtime_error(M + "the case has a system/postDict; sizing and costing read"
            " the tray hydraulics, which are refused on dry stages (C587 S-B3a2).  Remove it.");
    if (madsPool_)
        throw std::runtime_error(M + "evaluationBlock / threads are not served: the column's"
            " view is recorded in this process.");
    if (u->found("outputs") ? u->lookupWordList("outputs").size() != 2 : true)
        throw std::runtime_error(M + "unit '" + uname + "' must declare `outputs ( <distillate>"
            " <bottoms> );` (no side draws).");
    const auto outs = u->lookupWordList("outputs");
    const DictPtr op = u->subDict("operation");

    // ---- The share groups the case declares -------------------------------------------------
    std::vector<ShareGroup> groups;
    if (op->found("refluxReturn"))
    {
        ShareGroup g;
        const auto L = op->lookupDictList("refluxReturn");
        for (std::size_t m = 0; m < L.size(); ++m)
        {
            g.dictPath.push_back("units[0].operation.refluxReturn[" + std::to_string(m) + "].share");
            g.stage.push_back(static_cast<std::size_t>(L[m]->lookupScalar("stage")));
            g.start.push_back(L[m]->lookupScalar("share"));
        }
        groups.push_back(g);
    }
    if (op->found("feeds"))
    {
        const auto F = op->lookupDictList("feeds");
        for (std::size_t k = 0; k < F.size(); ++k)
        {
            if (!F[k]->found("stages")) continue;
            ShareGroup g;
            g.feed = F[k]->lookupWord("stream");
            const auto S = F[k]->lookupDictList("stages");
            for (std::size_t m = 0; m < S.size(); ++m)
            {
                g.dictPath.push_back("units[0].operation.feeds[" + std::to_string(k)
                                     + "].stages[" + std::to_string(m) + "].share");
                g.stage.push_back(static_cast<std::size_t>(S[m]->lookupScalar("stage")));
                g.start.push_back(S[m]->lookupScalar("share"));
            }
            groups.push_back(g);
        }
    }
    for (std::size_t a = 1; a < groups.size(); ++a)
        for (std::size_t m = 1; m < groups[a].stage.size(); ++m)
            if (groups[a].stage[m] <= groups[a].stage[m - 1])
                throw std::runtime_error(M + "feed '" + groups[a].feed + "': list its `stages`"
                    " top-down (increasing stage numbers); the cumulative rows read them in order.");

    // ---- NLP layout: continuous variables (scaled), then the shares -------------------------
    const std::size_t nC = vars_.size();
    sVector s(nC);
    for (std::size_t i = 0; i < nC; ++i)
    {
        const std::string w = afterLastDot(vars_[i].path);
        if (vars_[i].path.rfind("units[0].operation.", 0) != 0
            || (w != "refluxRatio" && w != "distillateRate"))
            throw std::runtime_error(M + "variable '" + vars_[i].path + "': the continuous"
                " variables of the relaxed column are `units[0].operation.refluxRatio` and"
                " `units[0].operation.distillateRate` (the view's Design columns); the shares"
                " are the case's `refluxReturn` and feed `stages` lists, not variables here.");
        s[i] = std::max(std::abs(vars_[i].x0), 0.25 * std::abs(vars_[i].hi - vars_[i].lo));
        if (!(s[i] > 0.0)) s[i] = 1.0;
    }
    std::size_t nX = nC;
    bool anyShare = false;
    for (auto& g : groups)
    {
        g.variable = g.stage.size() >= 2;
        g.first = nX;
        if (g.variable) { nX += g.stage.size(); anyShare = true; }
    }
    if (!anyShare)
        throw std::runtime_error(M + "nothing to relax: declare at least two candidate stages"
            " in `refluxReturn ( { stage <k>; share <c>; } ... )` or in a feed's `stages`.");
    const ShareGroup* reflux = (!groups.empty() && groups[0].feed.empty()) ? &groups[0] : nullptr;

    // ---- Responses ---------------------------------------------------------------------------
    std::size_t nComp = 0;
    std::vector<std::string> comps;
    auto resolve = [&](const std::string& key) -> Resp
    {
        Resp r; r.key = key;
        const auto dot = key.find('.');
        const std::string a = key.substr(0, dot), b = key.substr(dot + 1);
        auto compIndex = [&](const std::string& c) -> std::size_t
        {
            for (std::size_t i = 0; i < comps.size(); ++i) if (comps[i] == c) return i;
            throw std::runtime_error(M + "response '" + key + "': no component '" + c + "'");
        };
        if (a == uname)
        {
            if (b == "R")
            {
                for (std::size_t i = 0; i < nC; ++i)
                    if (afterLastDot(vars_[i].path) == "refluxRatio") { r.kind = Resp::Var; r.var = i; return r; }
                throw std::runtime_error(M + "response '" + key + "' reads the reflux ratio, which"
                    " is not a variable here; declare it or drop the term.");
            }
            r.kind = Resp::Outlet;
            if (b == "Q_condenser_kW") { r.row = 2 * nComp + 4; return r; }
            if (b == "Q_reboiler_kW")  { r.row = 2 * nComp + 5; return r; }
            if (b == "nStagesActive")  { r.row = 2 * nComp + 6; return r; }
        }
        else if (a == outs[0] || a == outs[1])
        {
            r.row = (a == outs[0]) ? 0 : nComp + 2;
            if (b == "F") { r.kind = Resp::Flow; return r; }
            if (b.rfind("x_", 0) == 0) { r.kind = Resp::Frac; r.comp = compIndex(b.substr(2)); return r; }
        }
        throw std::runtime_error(M + "response '" + key + "' is not one the relaxed problem can"
            " differentiate: allowed are <column>.R, <column>.Q_condenser_kW, <column>.Q_reboiler_kW,"
            " <column>.nStagesActive, <product>.F and <product>.x_<component> (C587 4.1).");
    };

    //  Components: from the first run's view (they are the case's; read once).
    std::vector<Resp> objResp;
    std::vector<scalar> objW;
    std::vector<Resp> conResp;
    bool tight = false;
    std::vector<bool> tightRow;              // per declared constraint: eq. 17 under the tight step
    std::size_t viewCallsTotal = 0;
    std::size_t failedTrials = 0;

    // ---- One trial -------------------------------------------------------------------------
    //  Rows: [share equalities][declared equalities][cumulative rows][declared inequalities].
    std::vector<std::size_t> eqDecl, inDecl;
    for (std::size_t k = 0; k < constraints_.size(); ++k)
        (constraints_[k].op == Constraint::Op::Equals ? eqDecl : inDecl).push_back(k);
    struct Cum { std::size_t g; std::size_t stage; };
    std::vector<Cum> cum;
    if (reflux && reflux->variable)
        for (std::size_t a = 0; a < groups.size(); ++a)
            if (!groups[a].feed.empty() && groups[a].variable)
                for (std::size_t m = 0; m + 1 < groups[a].stage.size(); ++m)
                    cum.push_back({a, groups[a].stage[m]});
    std::size_t nShareEq = 0;
    for (const auto& g : groups) if (g.variable) ++nShareEq;
    std::size_t nRows = nShareEq + eqDecl.size() + cum.size() + inDecl.size();

    auto normalised = [&](const ShareGroup& g, const sVector& x)
    {
        sVector c(g.stage.size());
        if (!g.variable) { c = g.start; return c; }
        scalar S = 0.0;
        for (std::size_t m = 0; m < c.size(); ++m) S += x[g.first + m];
        for (std::size_t m = 0; m < c.size(); ++m) c[m] = x[g.first + m] / S;
        return c;
    };

    //  S-B4b: the neighbourhood reshapes the clone into an ordinary column (`shape`), and every
    //  successful trial leaves its stage profile in `lastProfile` (the start A of a neighbour).
    std::function<void(const DictPtr&)> shape;
    UnitProfile lastProfile;
    scalar curNStages = 0.0;

    auto evaluate = [&](const sVector& x) -> Eval
    {
        Eval E;
        auto clone = Dictionary::fromFile(flowsheetDict_->sourceName());
        if (shape) shape(clone);
        curNStages = clone->lookupDictList("units")[0]->subDict("operation")->lookupScalar("nStages");
        StreamOverrides ov;
        for (std::size_t i = 0; i < nC; ++i) clone->setScalarAtPath(vars_[i].path, x[i] * s[i]);
        std::vector<sVector> cn(groups.size());
        for (std::size_t a = 0; a < groups.size(); ++a)
        {
            cn[a] = normalised(groups[a], x);
            for (std::size_t m = 0; m < cn[a].size(); ++m)
                clone->setScalarAtPath(groups[a].dictPath[m], cn[a][m]);
        }
        std::ostringstream sink;
        auto* coutBuf = std::cout.rdbuf(sink.rdbuf());
        auto* cerrBuf = std::cerr.rdbuf(sink.rdbuf());
        analytic::clearDesignRecords();
        analytic::setDesignRecording(true);
        ++ledger_.total;
        std::shared_ptr<const analytic::DesignRecord> rec;
        try
        {
            auto result = simulator_(clone, ov);
            E.cause = simulationFailure(result);
            if (E.cause.empty())
            {
                std::string cc;
                if (closureViolated(result, cc)) E.cause = cc;
            }
            if (E.cause.empty())
            {
                const auto pit = result.profiles.find(uname);
                lastProfile = (pit != result.profiles.end()) ? pit->second : UnitProfile{};
                auto it = analytic::designRecords().find(uname);
                if (it == analytic::designRecords().end())
                    E.cause = "the column recorded no design view (no full-MESH solve)";
                else if (!it->second->available)
                    E.cause = "branch change: the view refuses this regime (" + it->second->why + ")";
                else rec = it->second;
            }
        }
        catch (const std::exception& ex) { E.cause = std::string("the simulator threw: ") + ex.what(); }
        analytic::setDesignRecording(false);
        std::cout.rdbuf(coutBuf);
        std::cerr.rdbuf(cerrBuf);
        if (!rec)
        {
            ++failedTrials;
            ++ledger_.notConverged;
            std::cout << "      [trial] FAILED evaluation -- " << E.cause << "\n";
            return E;
        }
        const auto& S = rec->s;
        E.cond = S.condJs;
        E.viewCalls = S.residualEvals;
        viewCallsTotal += S.residualEvals;
        if (comps.empty())
        {
            nComp = rec->nComp; comps = rec->components;
        }
        const std::size_t nCol = S.columnNames.size();
        std::map<std::string, std::size_t> col;
        for (std::size_t c = 0; c < nCol; ++c) col[S.columnNames[c]] = c;
        const sVector& o = S.outletValue;
        E.fp = columnFingerprint(o, lastProfile);
        if (const auto tc = lastProfile.columns.find("T"); tc != lastProfile.columns.end()) E.T = tc->second;
        auto dOut = [&](std::size_t row, std::size_t c) { return S.dOutlet[row][c]; };

        //  A response: value and gradient over the view's columns.
        auto respond = [&](const Resp& r, bool tightNow, sVector& g) -> scalar
        {
            g.assign(nCol, 0.0);
            switch (r.kind)
            {
            case Resp::Var:
            {
                const auto it = col.find("refluxRatio");
                if (it != col.end()) g[it->second] = 1.0;
                return x[r.var] * s[r.var];
            }
            case Resp::Outlet:
                if (r.row >= o.size() && r.row == 2 * nComp + 6)
                    return curNStages;           //- an ordinary column: nStagesActive = nStages, fixed
                for (std::size_t c = 0; c < nCol; ++c) g[c] = dOut(r.row, c);
                return o[r.row];
            case Resp::Flow:
            {
                scalar F = 0.0;
                for (std::size_t i = 0; i < nComp; ++i)
                {
                    F += o[r.row + i];
                    for (std::size_t c = 0; c < nCol; ++c) g[c] += dOut(r.row + i, c);
                }
                return F;
            }
            case Resp::Frac:
            case Resp::Tight:
                break;
            }
            if (tightNow && reflux && r.row == 0)
            {
                //  Kraemer eq. 17: sum_k c_k y_{k,c} over the reflux candidates.
                const sVector& c = cn[0];
                scalar v = 0.0;
                for (std::size_t m = 0; m < c.size(); ++m)
                {
                    const std::size_t yrow = 2 * nComp + 7 + (reflux->stage[m] - 1) * nComp + r.comp;
                    v += c[m] * o[yrow];
                    for (std::size_t k = 0; k < nCol; ++k) g[k] += c[m] * dOut(yrow, k);
                    const auto it = col.find("refluxShare[stage " + std::to_string(reflux->stage[m]) + "]");
                    if (it != col.end()) g[it->second] += o[yrow];
                }
                return v;
            }
            scalar F = 0.0;
            for (std::size_t i = 0; i < nComp; ++i) F += o[r.row + i];
            const scalar xc = o[r.row + r.comp] / F;
            for (std::size_t c = 0; c < nCol; ++c)
            {
                scalar dF = 0.0;
                for (std::size_t i = 0; i < nComp; ++i) dF += dOut(r.row + i, c);
                g[c] = (dOut(r.row + r.comp, c) - xc * dF) / F;
            }
            return xc;
        };
        //  The view's columns -> NLP coordinates (the renormalisation's chain rule).
        auto toNLP = [&](const sVector& g) -> sVector
        {
            sVector d(nX, 0.0);
            for (std::size_t i = 0; i < nC; ++i)
            {
                const auto it = col.find(afterLastDot(vars_[i].path));
                if (it != col.end()) d[i] = g[it->second] * s[i];
            }
            for (std::size_t a = 0; a < groups.size(); ++a)
            {
                const auto& G = groups[a];
                if (!G.variable) continue;
                sVector dc(G.stage.size(), 0.0);
                for (std::size_t m = 0; m < dc.size(); ++m)
                {
                    const std::string nm = G.feed.empty()
                        ? "refluxShare[stage " + std::to_string(G.stage[m]) + "]"
                        : "feedShare[" + G.feed + "][stage " + std::to_string(G.stage[m]) + "]";
                    const auto it = col.find(nm);
                    if (it == col.end())
                        throw std::runtime_error(M + "the column's view has no column '" + nm + "'");
                    dc[m] = g[it->second];
                }
                scalar Ssum = 0.0, proj = 0.0;
                for (std::size_t m = 0; m < dc.size(); ++m) Ssum += x[G.first + m];
                for (std::size_t m = 0; m < dc.size(); ++m) proj += cn[a][m] * dc[m];
                for (std::size_t m = 0; m < dc.size(); ++m) d[G.first + m] = (dc[m] - proj) / Ssum;
            }
            return d;
        };

        //  Objective.
        E.gradF.assign(nX, 0.0);
        scalar f = 0.0;
        for (std::size_t t = 0; t < objResp.size(); ++t)
        {
            sVector g;
            f += objW[t] * respond(objResp[t], false, g);
            const sVector d = toNLP(g);
            for (std::size_t j = 0; j < nX; ++j) E.gradF[j] += objW[t] * d[j];
        }
        const scalar sg = (objSense_ == Sense::Maximise) ? -1.0 : 1.0;
        E.f = sg * f;
        for (auto& v : E.gradF) v *= sg;

        //  Rows.
        E.c.assign(nRows, 0.0);
        E.J.assign(nRows, sVector(nX, 0.0));
        E.resp.assign(constraints_.size(), 0.0);
        std::size_t r = 0;
        for (const auto& G : groups)
        {
            if (!G.variable) continue;
            for (std::size_t m = 0; m < G.stage.size(); ++m)
            { E.c[r] += x[G.first + m]; E.J[r][G.first + m] = 1.0; }
            E.c[r] -= 1.0;
            ++r;
        }
        auto declared = [&](std::size_t k, std::size_t row)
        {
            if (k >= conResp.size()) return;           //- the probe run: responses not yet resolved
            const auto& C = constraints_[k];
            sVector g;
            const scalar v = respond(conResp[k], tight && tightRow[k], g);
            E.resp[k] = v;
            const sVector d = toNLP(g);
            if (C.op == Constraint::Op::Equals)
            { E.c[row] = (v - C.rhs) / C.tol; for (std::size_t j = 0; j < nX; ++j) E.J[row][j] = d[j] / C.tol; }
            else if (C.op == Constraint::Op::AtMost)
            { E.c[row] = v - C.rhs; E.J[row] = d; }
            else
            { E.c[row] = C.rhs - v; for (std::size_t j = 0; j < nX; ++j) E.J[row][j] = -d[j]; }
        };
        for (std::size_t k : eqDecl) declared(k, r++);
        for (const auto& q : cum)
        {
            //  sum_{t<=s} phi_t - sum_{j<=s} c_j <= 0, linear in the RAW shares' normalised values;
            //  written on the raw variables (each group's sum is held to 1 by its equality).
            const auto& G = groups[q.g];
            for (std::size_t m = 0; m < G.stage.size(); ++m)
                if (G.stage[m] <= q.stage) { E.c[r] += x[G.first + m]; E.J[r][G.first + m] += 1.0; }
            for (std::size_t m = 0; m < reflux->stage.size(); ++m)
                if (reflux->stage[m] <= q.stage) { E.c[r] -= x[reflux->first + m]; E.J[r][reflux->first + m] -= 1.0; }
            ++r;
        }
        for (std::size_t k : inDecl) declared(k, r++);
        if (reflux)
        {
            sVector g;
            Resp na; na.kind = Resp::Outlet; na.row = 2 * nComp + 6;
            E.nAct = respond(na, false, g);
        }
        else E.nAct = curNStages;
        E.ok = true;
        for (scalar v : E.c) if (!std::isfinite(v)) E.ok = false;
        if (!std::isfinite(E.f)) E.ok = false;
        if (!E.ok)
        {
            ++failedTrials; ++ledger_.nonFinite;
            std::cout << "      [trial] FAILED evaluation -- a response is not finite\n";
        }
        return E;
    };

    // ---- The start, the probe run, the responses ---------------------------------------------
    sVector x0(nX, 0.0), lo(nX, 0.0), hi(nX, 1.0);
    std::vector<std::string> varNames;
    for (std::size_t i = 0; i < nC; ++i)
    {
        x0[i] = vars_[i].x0 / s[i]; lo[i] = vars_[i].lo / s[i]; hi[i] = vars_[i].hi / s[i];
        varNames.push_back(vars_[i].path + "/s");
    }
    for (const auto& g : groups)
        if (g.variable)
            for (std::size_t m = 0; m < g.stage.size(); ++m)
            {
                x0[g.first + m] = g.start[m];
                varNames.push_back((g.feed.empty() ? std::string("c[stage ") : "phi[" + g.feed + "][stage ")
                                   + std::to_string(g.stage[m]) + "]");
            }
    std::cout << "\n=============  Relaxed column design (method columnRelaxation)  =============\n"
              << "  unit:          " << uname << "  (full MESH; Kraemer, Kossack & Marquardt 2009,\n"
              << "                 superstructure (a), Fig. 2 p. 6752: the reflux and the feeds\n"
              << "                 distributed over candidate stages by continuous shares)\n";
    for (std::size_t i = 0; i < nC; ++i)
        std::cout << "  variable:      " << vars_[i].path << "  [" << vars_[i].lo << ", " << vars_[i].hi
                  << "]  start " << vars_[i].x0 << " (" << vars_[i].x0Source << ")\n";
    for (const auto& g : groups)
    {
        std::cout << "  " << (g.feed.empty() ? "reflux shares: " : ("feed '" + g.feed + "' shares: "));
        for (std::size_t m = 0; m < g.stage.size(); ++m)
            std::cout << "stage " << g.stage[m] << " (" << g.start[m] << ")  ";
        std::cout << (g.variable ? "" : "  -- one candidate: fixed") << "\n";
    }
    std::cout << "  rows:          " << nShareEq << " share sum(s) = 1; " << cum.size()
              << " cumulative row(s) sum_{t<=s} phi_t <= sum_{j<=s} c_j (each feed below the reflux);\n"
              << "                 " << constraints_.size() << " declared constraint(s)\n"
              << "  gradients:     the column's analytic view (C587 S-B2/S-B3b): share and design columns\n"
              << "                 of J in closed form, the State block differenced; one solve per trial\n"
              << "                 from the case's seed (no warm start)\n"
              << "  tolerance:     KKT error E_0 <= " << ipTol_ << "  (options.ipTol)\n";

    const Eval probe = evaluate(x0);
    if (!probe.ok)
        throw std::runtime_error(M + "the case could not be evaluated at its own start ("
            + probe.cause + ").");
    if (objKind_ == Kind::WeightedSum)
        for (const auto& t : objTerms_) { objResp.push_back(resolve(t.path)); objW.push_back(t.weight); }
    else if (objKind_ == Kind::Kpi || objKind_ == Kind::Stream)
    { objResp.push_back(resolve(objPath_)); objW.push_back(1.0); }
    else
        throw std::runtime_error(M + "objective kind must be kpi, stream or weightedSum (a cost"
            " needs the post chain, refused here).");
    for (const auto& c : constraints_)
    {
        if (!c.terms.empty())
            throw std::runtime_error(M + "a constraint with `terms` is not built for this"
                " method (its rows are single responses of the column's analytic view);"
                " use `method sqp;` or `method interiorPoint;`.");
        conResp.push_back(resolve(c.path));
    }
    tightRow.assign(constraints_.size(), false);
    for (std::size_t k = 0; k < constraints_.size(); ++k)
        tightRow[k] = conResp[k].kind == Resp::Frac && conResp[k].row == 0
                   && constraints_[k].op != Constraint::Op::Equals;

    //  The view's objective against the run's own publication, once, at the start (the same
    //  responses read two ways; the weights' dimensions are checked by the publication's reader).
    {
        auto clone = Dictionary::fromFile(flowsheetDict_->sourceName());
        std::ostringstream sink;
        auto* cb = std::cout.rdbuf(sink.rdbuf());
        SimulationResult r0;
        try { r0 = simulator_(clone, StreamOverrides{}); }
        catch (...) { std::cout.rdbuf(cb); throw; }
        std::cout.rdbuf(cb);
        ++ledger_.total;
        const scalar fPub = readObjective(r0, objKind_, objPath_, objTerms_);
        const Eval e0 = evaluate(x0);
        const scalar fView = (objSense_ == Sense::Maximise) ? -e0.f : e0.f;
        std::cout << "  objective at the case's start: " << std::setprecision(12) << fPub
                  << " (the run's publication), " << fView << " (the view's outlets)\n";
    }

    std::vector<std::string> rowNames;
    sVector cL(nRows, 0.0), cU(nRows, 0.0);
    {
        std::size_t r = 0;
        for (const auto& g : groups) if (g.variable)
            rowNames.push_back(g.feed.empty() ? "sum c = 1" : "sum phi[" + g.feed + "] = 1"), ++r;
        for (std::size_t k : eqDecl) rowNames.push_back(constraints_[k].path), ++r;
        for (const auto& q : cum)
        {
            rowNames.push_back("feed '" + groups[q.g].feed + "' below the reflux at stage "
                               + std::to_string(q.stage));
            cL[r++] = -solver::kInf;
        }
        for (std::size_t k : inDecl) { rowNames.push_back(constraints_[k].path); cL[r++] = -solver::kInf; }
    }

    auto strip = [&](const ShareGroup& g, const sVector& x)
    {
        std::ostringstream o;
        o << std::fixed << std::setprecision(4);
        for (std::size_t m = 0; m < g.stage.size(); ++m)
            o << (m ? " " : "") << (g.variable ? x[g.first + m] : g.start[m]);
        return o.str();
    };
    auto printShares = [&](const sVector& x, const std::string& pad)
    {
        for (const auto& g : groups)
            std::cout << pad << (g.feed.empty() ? "c   " : "phi[" + g.feed + "] ")
                      << "stages " << g.stage.front() << ".." << g.stage.back() << ":  " << strip(g, x) << "\n";
    };
    auto largestFraction = [&](const sVector& x)
    {
        scalar worst = 0.0;
        for (const auto& g : groups) if (g.variable)
            for (std::size_t m = 0; m < g.stage.size(); ++m)
                worst = std::max(worst, std::min(x[g.first + m], 1.0 - x[g.first + m]));
        return worst;
    };

    // ---- The gradient audit: whole solves, Richardson-extrapolated --------------------------
    //  Forward differences at h and h/2, D_R = 2 D(h/2) - D(h) (removes the O(h) term); h = 1e-3
    //  in the NLP's coordinates (scaled continuous variables, raw shares).
    //  The audit returns the error of the Lagrangian gradient in the IP's SCALED dual residual:
    //  E_0 divides ||grad L||_inf by s_d = max(s_max, (||lambda||_1 + ||z||_1)/(m + nBounds))/s_max
    //  (InteriorPoint.cpp:311, s_max = 100), so eps_L / s_d is the part of E_0 the gradients
    //  cannot certify -- the floor under which ipTol asks for nothing the evaluation can show.
    auto audit = [&](const solver::IPResult& R, const std::string& where)
    {
        const sVector& x = R.x;
        const sVector& lambda = R.lambda;
        const Eval base = evaluate(x);
        if (!base.ok) { std::cout << "  [audit " << where << "] base point failed\n"; return 0.0; }
        std::cout << "\n  GRADIENT AUDIT at the " << where << " point (adapter vs whole solves):\n"
                  << "  forward differences D(h) at h = 1e-3, 5e-4, 2.5e-4 (NLP coordinates); Richardson\n"
                  << "  D_R(h) = 2 D(h/2) - D(h) removes the O(h) term, D_RR = (4 D_R(h/2) - D_R(h)) / 3 the\n"
                  << "  O(h^2) term; |D_R(h/2) - D_RR| estimates the reference's own error.\n"
                  << "    variable                         row               adapter          D_RR"
                     "             |adapter - D_RR|  |D_R(h/2) - D_RR|\n";
        scalar epsL = 0.0, epsRef = 0.0;
        for (std::size_t j = 0; j < nX; ++j)
        {
            const scalar h = 1.0e-3;
            sVector x1 = x, x2 = x, x4 = x;
            x1[j] += h; x2[j] += 0.5 * h; x4[j] += 0.25 * h;
            const Eval e1 = evaluate(x1), e2 = evaluate(x2), e4 = evaluate(x4);
            if (!e1.ok || !e2.ok || !e4.ok)
            { std::cout << "    " << varNames[j] << ": a perturbed solve failed\n"; continue; }
            scalar eRef = 0.0;
            auto line = [&](const std::string& row, scalar ad, scalar f0, scalar f1, scalar f2,
                            scalar f4, scalar w)
            {
                const scalar D1 = (f1 - f0) / h, D2 = (f2 - f0) / (0.5 * h), D4 = (f4 - f0) / (0.25 * h);
                const scalar R1 = 2.0 * D2 - D1, R2 = 2.0 * D4 - D2, RR = (4.0 * R2 - R1) / 3.0;
                std::cout << "    " << std::left << std::setw(33) << varNames[j] << std::setw(18)
                          << row.substr(0, 17) << std::right << std::scientific << std::setprecision(8)
                          << std::setw(16) << ad << " " << std::setw(16) << RR << "  "
                          << std::setprecision(2) << std::setw(10) << std::abs(ad - RR) << "        "
                          << std::setw(10) << std::abs(R2 - RR) << "\n";
                eRef += w * std::abs(R2 - RR);
                return w * std::abs(ad - RR);
            };
            scalar e = line("objective", base.gradF[j], base.f, e1.f, e2.f, e4.f, 1.0);
            for (std::size_t r = 0; r < nRows; ++r)
            {
                if (r < nShareEq || rowNames[r].rfind("feed '", 0) == 0) continue;   // linear rows: exact
                const scalar lam = r < lambda.size() ? std::abs(lambda[r]) : 0.0;
                e += line(rowNames[r], base.J[r][j], base.c[r], e1.c[r], e2.c[r], e4.c[r], lam);
            }
            epsL = std::max(epsL, e);
            epsRef = std::max(epsRef, eRef);
        }
        scalar l1 = 0.0, z1 = 0.0;
        for (scalar v : lambda) l1 += std::abs(v);
        for (scalar v : R.zLower) z1 += std::abs(v);
        for (scalar v : R.zUpper) z1 += std::abs(v);
        std::size_t nB = 0;
        for (std::size_t j = 0; j < nX; ++j) nB += (std::isfinite(lo[j]) ? 1 : 0) + (std::isfinite(hi[j]) ? 1 : 0);
        const scalar sMax = 100.0;
        const scalar sd = std::max(sMax, (l1 + z1) / static_cast<scalar>(nRows + std::max<std::size_t>(nB, 1))) / sMax;
        std::cout << "  row multipliers lambda:";
        for (std::size_t r = 0; r < lambda.size(); ++r)
            std::cout << " " << rowNames[r] << " " << std::scientific << std::setprecision(4) << lambda[r] << ";";
        std::cout << "\n  largest error of a Lagrangian-gradient entry, |dgradF| + sum |lambda_r| |dJ_r|:"
                  << std::scientific << std::setprecision(3) << " eps_L = " << epsL
                  << "  (the reference's own, same sum: " << epsRef << ")\n"
                  << "  the IP's dual scaling s_d = " << sd << " (||lambda||_1 " << l1 << ", ||z||_1 " << z1
                  << "); eps_L / s_d = " << epsL / sd << "  (the part of E_0 the gradients cannot certify)\n";
        return epsL / sd;
    };

    // ---- The two steps -----------------------------------------------------------------------
    auto step = [&](const std::string& word, const sVector& xs) -> solver::IPResult
    {
        std::cout << "\n---- " << word << " ----\n";
        const std::size_t solvesBefore = static_cast<std::size_t>(ledger_.total);
        ColumnNLP nlp(evaluate, xs, lo, hi, cL, cU, varNames, rowNames, relaxRowSecant_);
        solver::IPOptions ipo;
        ipo.par.tol = ipTol_;
        ipo.par.maxIterations = static_cast<std::size_t>(std::max(1, maxIter_));
        std::ostringstream ipLog;
        ipo.log = &ipLog;
        const solver::IPResult R = solver::InteriorPoint::solve(nlp, ipo);
        std::cout << "  it   objective         E_0 (KKT)   nStagesActive  largest-frac  cond(J_s)   ";
        for (std::size_t k = 0; k < constraints_.size(); ++k) std::cout << constraints_[k].path << "   ";
        std::cout << "\n";
        const auto& its = nlp.iterates();
        auto row = [&](std::size_t it, const sVector& x, const Eval& e, scalar E0)
        {
            const scalar fu = (objSense_ == Sense::Maximise) ? -e.f : e.f;
            std::cout << "  " << std::setw(3) << it << "  " << std::setprecision(10) << std::defaultfloat
                      << std::setw(16) << fu << "  " << std::scientific << std::setprecision(2) << E0
                      << "    " << std::fixed << std::setprecision(4) << std::setw(9) << (reflux ? e.nAct : std::nan(""))
                      << "      " << std::setw(8) << largestFraction(x) << "    " << std::scientific
                      << std::setprecision(2) << e.cond << "   " << std::setprecision(8);
            for (scalar v : e.resp) std::cout << v << "   ";
            std::cout << "\n";
            printShares(x, "         ");
        };
        for (std::size_t it = 0; it < its.size(); ++it)
            row(it, its[it].x, its[it].e, it < R.kktHistory.size() ? R.kktHistory[it] : 0.0);
        const Eval& fin = nlp.at(R.x);
        if (fin.ok) row(its.size(), R.x, fin, R.kktError);
        std::cout << "  " << word << ": " << solver::statusName(R.status) << " (" << R.message << "); "
                  << R.iterations << " iterations, " << (static_cast<std::size_t>(ledger_.total) - solvesBefore)
                  << " column solves; ";
        if (nlp.rowSecant())
            std::cout << "row secants " << nlp.secant().updates() << " updates, " << nlp.secant().skipped()
                      << " skipped, " << nlp.secant().curvedRows() << " curved function(s)\n";
        else
            std::cout << "BFGS " << nlp.bfgs().updates() << " updates, "
                      << nlp.bfgs().damped() << " damped, " << nlp.bfgs().skipped() << " skipped\n";
        if (!R.trace.rows.empty())
        {
            //  The barrier path: a mu that never moves says no barrier subproblem was solved.
            std::size_t drops = 0;
            for (std::size_t k = 1; k < R.trace.rows.size(); ++k)
                if (R.trace.rows[k].mu < R.trace.rows[k - 1].mu) ++drops;
            std::cout << "  barrier parameter: mu " << std::scientific << std::setprecision(1)
                      << R.trace.rows.front().mu << " -> " << R.trace.rows.back().mu << ", lowered "
                      << drops << " time(s)\n";
        }
        return R;
    };

    const solver::IPResult Rl = step("LOOSE: the purity as declared (Kraemer sec. 5.5, p. 6755)", x0);
    scalar epsLoose = 0.0, epsTight = -1.0;
    if (relaxAudit_) epsLoose = audit(Rl, "loose optimum");
    bool anyTight = false;
    for (bool b : tightRow) anyTight = anyTight || b;
    solver::IPResult Rt = Rl;
    if (anyTight && reflux && reflux->variable)
    {
        tight = true;
        std::cout << "\n  TIGHT purity (Kraemer et al. 2009, eq. 17, p. 6754): a distillate bound"
                     " x_D,c >= p becomes sum_k c_k y_{k,c} >= p, y_k the vapour of reflux candidate k;"
                     " an upper bound is mirrored.  Started from the loose answer.\n";
        Rt = step("TIGHT: eq. 17", Rl.x);
        if (relaxAudit_) epsTight = audit(Rt, "tight optimum");
    }
    else
        std::cout << "\n  TIGHT step: not run -- " << (reflux && reflux->variable
                     ? "no distillate purity bound is declared"
                     : "one reflux candidate: eq. 17 is the loose row itself") << ".\n";

    const sVector& xF = Rt.x;
    const Eval& eF = evaluate(xF);
    std::cout << "\n=============  Relaxed answer  =============\n";
    for (std::size_t i = 0; i < nC; ++i)
        std::cout << "  " << vars_[i].path << " = " << std::setprecision(8) << std::defaultfloat
                  << xF[i] * s[i] << "\n";
    printShares(xF, "  ");
    if (eF.ok)
    {
        std::cout << "  objective " << std::setprecision(10)
                  << ((objSense_ == Sense::Maximise) ? -eF.f : eF.f) << ";  nStagesActive ";
        if (reflux) std::cout << std::setprecision(6) << eF.nAct << "\n";
        else std::cout << "fixed (no reflux shares: every stage of `nStages` is wet)\n";
    }
    std::cout << "  largest fractional share " << std::setprecision(3) << std::scientific
              << largestFraction(xF) << "  (" << (largestFraction(xF) <= 1.0e-3 ? "integral to 1e-3"
              : "FRACTIONAL") << ")\n"
              << "  column solves " << ledger_.total << ", failed " << failedTrials
              << ", view residual evaluations " << viewCallsTotal << "\n";
    if (relaxAudit_)
    {
        std::cout << "  gradient audit, scaled (eps_L / s_d): " << epsLoose << " (loose), ";
        if (epsTight < 0.0) std::cout << "tight not run"; else std::cout << epsTight << " (tight)";
        std::cout << ";  ipTol " << ipTol_ << "\n";
    }
    std::cout << "  The relaxed optimum is a local one; nothing here proves it global.\n"
              << "============================================\n";
    std::ofstream csv(reportFile_);
    const scalar sgU = (objSense_ == Sense::Maximise) ? -1.0 : 1.0;   // the user's objective = sg * f
    csv << std::setprecision(12) << "step,objective,kktError,iterations\n"
        << "loose," << sgU * Rl.objective << "," << Rl.kktError << "," << Rl.iterations << "\n";
    if (tight) csv << "tight," << sgU * Rt.objective << "," << Rt.kktError << "," << Rt.iterations << "\n";

    // =====================================================================================
    //  S-B4b: THE NEIGHBOURHOOD OF ORDINARY COLUMNS (C587 DESIGN 4.2 steps 3-6).
    //  Stage counts floor/ceil of nStagesActive* and one more on each side (so +-1 also when
    //  the relaxed count is integral); each feed with candidate `stages` (two or more) s*-1,
    //  s*, s*+1 around its dominant stage (a one-stage feed, `feedStage` included, is fixed) in
    //  BOTTOM numbering (b = nStages - s + 1, the reboiler b = 1), so a feed keeps its height
    //  above the reboiler when the stage count moves.  A TUPLE loop internal to this method
    //  (the one-integer limit of runIntegerEnumeration, OptimizationDriver.cpp:2073-2081,
    //  stays: lifting it for every method is queued separately).  Each neighbour is an
    //  ordinary column (no shares: `refluxReturn` removed, each feed on one `stage`) with
    //  (R, D) re-optimised by the same IP from the relaxed (R, D), from TWO starts:
    //    A  the relaxed profile restricted to its wet stages, handed as the column's declared
    //       stageProfile (resampled to the neighbour's count by the column, announced); a
    //       declared seed has no fallback to the default seed (DistillationColumn.cpp:1667-1672:
    //       the thermodynamic retry runs only when no seed is declared), so a start-A trial that
    //       does not converge is a FAILED evaluation and cannot change branch silently;
    //    B  the unit's own seed (the case's 0/, exactly as a plain run).
    // =====================================================================================
    const bool wasTight = tight;
    const scalar fRelaxed = eF.ok ? ((objSense_ == Sense::Maximise) ? -eF.f : eF.f) : std::nan("");
    const sVector xRelaxed = xF;
    const auto Nsup = static_cast<long>(op->lookupScalar("nStages"));
    const scalar nActStar = (reflux && eF.ok) ? eF.nAct : static_cast<scalar>(Nsup);

    //  Start A: the relaxed profile, its wet stages (from the topmost stage of the rounded
    //  active count down to the reboiler), renumbered 1..M; only `T` and the `x_` columns
    //  (what the reader takes, DistillationColumn.cpp:285-330).
    UnitProfile seedA;
    {
        const UnitProfile relaxedProfile = lastProfile;          // eF's run (the last evaluate)
        const long nWet = std::max(2L, std::min(Nsup, std::lround(nActStar)));
        const std::size_t k0 = static_cast<std::size_t>(Nsup - nWet);
        seedA.xAxis = "stage";
        sVector st;
        for (long j = 0; j < nWet; ++j) st.push_back(static_cast<scalar>(j + 1));
        seedA.columns["stage"] = st;
        for (const auto& [name, col] : relaxedProfile.columns)
            if ((name == "T" || name.rfind("x_", 0) == 0) && col.size() == static_cast<std::size_t>(Nsup))
                seedA.columns[name] = sVector(col.begin() + static_cast<long>(k0), col.end());
        if (!seedA.columns.count("T"))
            throw std::runtime_error(M + "the relaxed column published no stage profile with T and"
                " x_ columns; start A of the neighbourhood cannot be built.");
    }

    //  The feeds, by position in the case's `feeds` list (or the one `feedStage`).
    struct FeedPos { std::string name; long bStar = 0; bool moves = false; std::vector<long> cand; };
    std::vector<FeedPos> feedPos;
    const bool feedList = op->found("feeds");
    if (feedList)
    {
        const auto F = op->lookupDictList("feeds");
        for (std::size_t k = 0; k < F.size(); ++k)
        {
            FeedPos fp; fp.name = F[k]->lookupWord("stream");
            long sStar = 0;
            if (F[k]->found("stages"))
            {
                const ShareGroup* G = nullptr;
                for (const auto& g : groups) if (g.feed == fp.name) G = &g;
                const sVector c = normalised(*G, xRelaxed);
                std::size_t mBest = 0;
                for (std::size_t m = 1; m < c.size(); ++m) if (c[m] > c[mBest]) mBest = m;
                sStar = static_cast<long>(G->stage[mBest]);
                fp.moves = G->variable;
                for (std::size_t st : G->stage) fp.cand.push_back(static_cast<long>(st));
            }
            else sStar = static_cast<long>(F[k]->lookupScalar("stage"));
            fp.bStar = Nsup - sStar + 1;
            feedPos.push_back(fp);
        }
    }
    else if (op->found("feedStage"))
    {
        FeedPos fp; fp.name = "feedStage";
        fp.bStar = Nsup - static_cast<long>(op->lookupScalar("feedStage")) + 1;
        fp.moves = false;   // one declared stage: the case made no decision of it, so it stays
        feedPos.push_back(fp);
    }

    std::vector<long> refluxCand;
    if (reflux && reflux->variable)
        for (std::size_t st : reflux->stage) refluxCand.push_back(static_cast<long>(st));
    std::vector<long> counts;
    {
        const long r = std::lround(nActStar);
        if (std::abs(nActStar - static_cast<scalar>(r)) <= 1.0e-3) counts = { r - 1, r, r + 1 };
        else
        {
            const long fl = static_cast<long>(std::floor(nActStar));
            counts = { fl - 1, fl, fl + 1, fl + 2 };
        }
    }

    struct Neighbour
    {
        long N = 0;
        std::vector<long> b, s;            // per feed: bottom and top numbering
        std::string inadmissible;          // non-empty: listed, not run
        std::string skipped;               // non-empty: listed, not run (the stage-count assumption below)
        struct Start
        {
            bool ran = false, ok = false, ipConverged = false, feasible = false;
            std::string why;
            scalar f = 0.0;                // the user's objective
            sVector x;                     // the IP's answer (scaled R, D)
            std::size_t iterations = 0, solves = 0;
            std::uint64_t fp = 0;
            sVector T, resp;
        } st[2];
        bool twoStates = false;
        std::string twoStatesNote;
        int won = -1;                      // 0 = A, 1 = B
    };
    std::vector<Neighbour> nbs;
    for (long N2 : counts)
    {
        std::vector<std::vector<long>> choice;
        for (const auto& fp : feedPos)
            choice.push_back(fp.moves ? std::vector<long>{ fp.bStar - 1, fp.bStar, fp.bStar + 1 }
                                      : std::vector<long>{ fp.bStar });
        std::vector<std::size_t> idx(choice.size(), 0);
        for (;;)
        {
            Neighbour nb; nb.N = N2;
            for (std::size_t k = 0; k < choice.size(); ++k)
            {
                const long b = choice[k][idx[k]];
                nb.b.push_back(b);
                nb.s.push_back(N2 - b + 1);
            }
            //  The neighbour inside the POSED problem: an ordinary column of N2 stages is the
            //  superstructure with the reflux on stage Nsup - N2 + 1 and each feed on
            //  Nsup - b + 1 (the W0 identity); both must be declared candidates.
            const long kRefl = Nsup - N2 + 1;
            if (N2 < 3) nb.inadmissible = "fewer than 3 stages";
            else if (refluxCand.empty() ? N2 != Nsup
                     : std::find(refluxCand.begin(), refluxCand.end(), kRefl) == refluxCand.end())
                nb.inadmissible = refluxCand.empty()
                    ? "the stage count is not a variable here (no reflux shares declared): nStages "
                      + std::to_string(Nsup) + " is the case's"
                    : "reflux on superstructure stage " + std::to_string(kRefl)
                      + ", not a declared `refluxReturn` candidate";
            for (std::size_t k = 0; k < nb.s.size() && nb.inadmissible.empty(); ++k)
            {
                if (nb.s[k] < 2)
                    nb.inadmissible = "feed '" + feedPos[k].name + "' on stage " + std::to_string(nb.s[k])
                        + ": a feed on or above the reflux return (stage 1 refused, ColumnCommon.cpp:64-73)";
                else if (nb.s[k] > N2)
                    nb.inadmissible = "feed '" + feedPos[k].name + "' below the reboiler";
                else if (!feedPos[k].cand.empty()
                         && std::find(feedPos[k].cand.begin(), feedPos[k].cand.end(), Nsup - nb.b[k] + 1)
                            == feedPos[k].cand.end())
                    nb.inadmissible = "feed '" + feedPos[k].name + "' on superstructure stage "
                        + std::to_string(Nsup - nb.b[k] + 1) + ", not a declared candidate";
            }
            nbs.push_back(nb);
            std::size_t k = 0;
            while (k < idx.size() && ++idx[k] == choice[k].size()) { idx[k] = 0; ++k; }
            if (k == idx.size()) break;
        }
    }

    //  The ordinary column a neighbour is.
    auto shapeFor = [&](const Neighbour& nb) -> std::function<void(const DictPtr&)>
    {
        return [&, nb](const DictPtr& c)
        {
            const DictPtr o = c->lookupDictList("units")[0]->subDict("operation");
            o->erase("refluxReturn");
            o->setScalarAtPath("nStages", static_cast<scalar>(nb.N));
            if (feedList)
            {
                const auto F = o->lookupDictList("feeds");
                for (std::size_t k = 0; k < F.size(); ++k)
                {
                    F[k]->erase("stages");
                    F[k]->erase("stage");
                    F[k]->insert("stage", EntryValue{ static_cast<scalar>(nb.s[k]) });
                }
            }
            else if (!feedPos.empty())
                o->setScalarAtPath("feedStage", static_cast<scalar>(nb.s[0]));
        };
    };

    //  The NLP of an ordinary column: (R, D) only, the declared rows only, no eq. 17.
    groups.clear();
    reflux = nullptr;
    cum.clear();
    nShareEq = 0;
    nX = nC;
    tight = false;
    nRows = eqDecl.size() + inDecl.size();
    lo.resize(nC); hi.resize(nC); varNames.resize(nC);
    rowNames.clear();
    cL.assign(nRows, 0.0); cU.assign(nRows, 0.0);
    for (std::size_t k : eqDecl) rowNames.push_back(constraints_[k].path);
    for (std::size_t k : inDecl) { cL[rowNames.size()] = -solver::kInf; rowNames.push_back(constraints_[k].path); }
    const sVector xStartRD(xRelaxed.begin(), xRelaxed.begin() + static_cast<long>(nC));
    auto userF = [&](const Eval& e) { return (objSense_ == Sense::Maximise) ? -e.f : e.f; };
    auto better = [&](scalar a, scalar b) { return objSense_ == Sense::Maximise ? a > b : a < b; };
    auto setStart = [&](int a)
    {
        if (a == 0) InternalStateIO::setSeedOverride({ { uname, { { "stageProfile", seedA } } } });
        else InternalStateIO::clearSeedOverride();
    };
    auto maxDT = [](const sVector& a, const sVector& b)
    {
        if (a.size() != b.size()) return std::numeric_limits<scalar>::infinity();
        scalar d = 0.0;
        for (std::size_t j = 0; j < a.size(); ++j) d = std::max(d, std::abs(a[j] - b[j]));
        return d;
    };

    std::cout << "\n=============  The neighbourhood of ordinary columns (C587 S-B4b)  =============\n"
              << "  relaxed nStagesActive* " << std::setprecision(6) << nActStar << " -> stage counts";
    for (long c : counts) std::cout << " " << c;
    std::cout << " (floor/ceil and one more each side)\n";
    for (const auto& fp : feedPos)
        std::cout << "  feed '" << fp.name << "': dominant relaxed stage b* = " << fp.bStar
                  << " from the bottom (reboiler b = 1)" << (fp.moves ? ", tried b*-1, b*, b*+1" : ", fixed") << "\n";
    std::cout << "  each neighbour: an ordinary column, (R, D) re-optimised by Choupo-IP from the relaxed"
                 " (R, D),\n  from start A (the relaxed profile's " << seedA.columns["stage"].size()
              << " wet stages, declared stageProfile, in memory) and start B (the unit's own seed);\n"
                 "  evaluated serially (one view is recorded per process; a pool is refused above)\n";

    //  ORDER AND THE SKIP.  The stage counts are evaluated outward from the relaxed N* (nearest
    //  first; the table below stays in ascending order).  When every admissible feed position
    //  of a count N has been evaluated and none is feasible (each has at least one start whose
    //  IP ended on a solved column that violates a constraint, and no start is feasible), the
    //  counts below N are NOT RUN.  This is an ASSUMPTION, announced on the log, not a proof:
    //  the feed positions are kept in bottom numbering, so a neighbour of N - 1 stages is a
    //  neighbour of N with one stage taken off above the upper feed, and the assumption is
    //  that taking a rectifying stage off makes no infeasible window feasible.  It holds for
    //  the usual case (purity rows that tighten as stages are removed); it is not proved for
    //  a multicomponent column, and the skipped feed positions are not shown infeasible.
    std::vector<long> order = counts;
    std::stable_sort(order.begin(), order.end(), [&](long a, long b)
        { return std::abs(static_cast<scalar>(a) - nActStar) < std::abs(static_cast<scalar>(b) - nActStar); });
    std::cout << "  order of evaluation (outward from the relaxed count):";
    for (long c : order) std::cout << " " << c;
    std::cout << "\n";
    bool haveWall = false;
    long wallN = 0;                        // the largest count found infeasible at every feed position

    const std::size_t solvesBeforeNb = static_cast<std::size_t>(ledger_.total);
    for (long Nnow : order)
    {
      if (haveWall && Nnow < wallN)
      {
        std::size_t nSkip = 0;
        for (auto& nb : nbs) if (nb.N == Nnow && nb.inadmissible.empty())
        {
            nb.skipped = "every feed position of " + std::to_string(wallN) + " stages is infeasible";
            ++nSkip;
        }
        std::cout << "  " << Nnow << " stages: " << nSkip << " feed position(s) SKIPPED, not run -- every feed"
                     " position of " << wallN << " stages is infeasible.\n"
                     "    ASSUMPTION (not a proof): with the feeds at the same heights above the reboiler, a"
                     " column with fewer\n    stages above them is not feasible where the taller one is not."
                     "  The skipped positions are NOT shown infeasible.\n";
        continue;
      }
      std::size_t nRan = 0, nShownInfeasible = 0;
      for (auto& nb : nbs)
      {
        if (nb.N != Nnow || !nb.inadmissible.empty()) continue;
        shape = shapeFor(nb);
        for (int a = 0; a < 2; ++a)
        {
            auto& S = nb.st[a];
            setStart(a);
            const std::size_t before = static_cast<std::size_t>(ledger_.total);
            ColumnNLP nlp(evaluate, xStartRD, lo, hi, cL, cU, varNames, rowNames, relaxRowSecant_);
            solver::IPOptions ipo;
            ipo.par.tol = ipTol_;
            ipo.par.maxIterations = static_cast<std::size_t>(std::max(1, maxIter_));
            std::ostringstream ipLog;
            ipo.log = &ipLog;
            const solver::IPResult R = solver::InteriorPoint::solve(nlp, ipo);
            S.ran = true;
            S.ipConverged = R.converged();
            S.iterations = R.iterations;
            S.x = R.x;
            const Eval e = evaluate(R.x);      // THE ROW'S RUN: the answer the table prints
            S.solves = static_cast<std::size_t>(ledger_.total) - before;
            S.ok = e.ok;
            S.why = e.ok ? (S.ipConverged ? "" : solver::statusName(R.status)) : e.cause;
            if (e.ok)
            {
                S.f = userF(e); S.fp = e.fp; S.T = e.T; S.resp = e.resp;
                S.feasible = R.constraintViolation <= 1.0e-6;
            }
        }
        //  Two starts, two columns?  Compared at the SAME design first: start A run at B's
        //  (R, D); a stage T apart by more than 1e-3 K there is a second steady state.
        if (nb.st[0].ok && nb.st[1].ok)
        {
            const scalar df = std::abs(nb.st[0].f - nb.st[1].f);
            const scalar dT = maxDT(nb.st[0].T, nb.st[1].T);
            if (df > ipTol_ * std::max(1.0, std::abs(nb.st[1].f)) || dT > 1.0e-3)
            {
                setStart(0);
                const Eval eAB = evaluate(nb.st[1].x);
                const scalar dTsame = eAB.ok ? maxDT(eAB.T, nb.st[1].T) : std::nan("");
                std::ostringstream w;
                w << std::scientific << std::setprecision(2);
                if (eAB.ok && dTsame <= 1.0e-3)
                    w << "one steady state: at B's (R, D) start A converges to B's column (max |dT| "
                      << dTsame << " K); the two IP answers differ by |df| " << df << ", max |dT| " << dT << " K";
                else
                {
                    nb.twoStates = true;
                    w << "TWO STEADY STATES: at B's (R, D) start A gives another column ("
                      << (eAB.ok ? "max |dT| " : "start A failed there: ")
                      << (eAB.ok ? std::to_string(dTsame) + " K" : eAB.cause) << ")";
                }
                nb.twoStatesNote = w.str();
            }
        }
        int w = -1;
        for (int a = 0; a < 2; ++a)
            if (nb.st[a].ok && nb.st[a].feasible && (w < 0 || better(nb.st[a].f, nb.st[w].f))) w = a;
        nb.won = w;
        ++nRan;
        if (w < 0 && (nb.st[0].ok || nb.st[1].ok)) ++nShownInfeasible;
      }
      if (nRan > 0 && nShownInfeasible == nRan && (!haveWall || Nnow > wallN)) { haveWall = true; wallN = Nnow; }
    }
    shape = nullptr;
    InternalStateIO::clearSeedOverride();

    //  The table: every row, inadmissible and failed included, both starts, both numberings.
    std::cout << "\n  stages  feed stage(s) top [bottom]   start  objective          R            D [kmol/h]"
                 "    IP          feasible  it  solves  fingerprint\n";
    const Neighbour* best = nullptr;
    for (const auto& nb : nbs)
    {
        std::ostringstream fs;
        for (std::size_t k = 0; k < nb.s.size(); ++k) fs << (k ? "," : "") << nb.s[k] << " [" << nb.b[k] << "]";
        if (!nb.inadmissible.empty())
        {
            std::cout << "  " << std::right << std::setw(6) << nb.N << "  " << std::left << std::setw(28) << fs.str()
                      << std::right << "  --     INADMISSIBLE, not run: " << nb.inadmissible << "\n";
            continue;
        }
        if (!nb.skipped.empty())
        {
            std::cout << "  " << std::right << std::setw(6) << nb.N << "  " << std::left << std::setw(28) << fs.str()
                      << std::right << "  --     SKIPPED, not run (assumption): " << nb.skipped << "\n";
            continue;
        }
        for (int a = 0; a < 2; ++a)
        {
            const auto& S = nb.st[a];
            std::cout << "  " << std::right << std::setw(6) << nb.N << "  " << std::left << std::setw(28) << fs.str()
                      << std::right << "  " << (a == 0 ? "A" : "B") << (nb.won == a ? "*" : " ") << "    ";
            if (!S.ok) { std::cout << "FAILED -- " << S.why << "\n"; continue; }
            std::cout << std::setprecision(10) << std::defaultfloat << std::setw(16) << S.f << "  ";
            for (std::size_t i = 0; i < nC; ++i)
            {
                scalar v = S.x[i] * s[i];
                if (afterLastDot(vars_[i].path) == "distillateRate") v *= 3600.0;
                std::cout << std::setprecision(8) << std::setw(12) << v << "  ";
            }
            std::cout << std::left << std::setw(12) << (S.ipConverged ? "converged" : S.why.substr(0, 11))
                      << std::right << (S.feasible ? "yes" : "NO ") << "      " << std::setw(3) << S.iterations
                      << "  " << std::setw(5) << S.solves << "   " << std::hex << std::setw(16)
                      << std::setfill('0') << S.fp << std::dec << std::setfill(' ') << "\n";
        }
        if (!nb.twoStatesNote.empty()) std::cout << "          " << nb.twoStatesNote << "\n";
        if (nb.won >= 0 && (!best || better(nb.st[nb.won].f, best->st[best->won].f))) best = &nb;
    }
    std::size_t nTwo = 0;
    for (const auto& nb : nbs) nTwo += nb.twoStates ? 1 : 0;
    std::cout << "  (* = the start that won the row; R and D as the IP left them; fingerprint = FNV-1a over\n"
                 "   the column's outlets and stage profile, bit for bit)\n"
              << "  two steady states: " << (nTwo ? std::to_string(nTwo) + " neighbour(s), named above" : "none occurred")
              << ";  neighbourhood column solves " << (static_cast<std::size_t>(ledger_.total) - solvesBeforeNb) << "\n";
    for (const auto& nb : nbs)
    {
        if (!nb.inadmissible.empty()) { csv << "neighbour,N=" << nb.N << ",inadmissible\n"; continue; }
        if (!nb.skipped.empty())      { csv << "neighbour,N=" << nb.N << ",skipped\n"; continue; }
        for (int a = 0; a < 2; ++a)
        {
            csv << "neighbour,N=" << nb.N << ";feeds=";
            for (std::size_t k = 0; k < nb.s.size(); ++k) csv << (k ? "|" : "") << nb.s[k];
            csv << ";start=" << (a == 0 ? "A" : "B") << "," << (nb.st[a].ok ? nb.st[a].f : std::nan(""))
                << "," << (nb.st[a].ok && nb.st[a].feasible ? "feasible" : "not") << "," << nb.st[a].iterations << "\n";
        }
    }
    if (!best)
        throw std::runtime_error(M + "no neighbour converged to a feasible ordinary column; the"
            " relaxed answer has no integer column beside it (table above).");

    const auto& W = best->st[best->won];
    std::cout << "\n  BEST ORDINARY COLUMN: " << best->N << " stages, feed";
    for (std::size_t k = 0; k < best->s.size(); ++k)
        std::cout << " '" << feedPos[k].name << "' stage " << best->s[k] << " (" << best->b[k] << " from the bottom)";
    std::cout << ", start " << (best->won == 0 ? "A" : "B") << "; objective " << std::setprecision(10) << W.f << "\n";
    for (std::size_t i = 0; i < nC; ++i)
        std::cout << "  " << vars_[i].path << " = " << std::setprecision(17) << W.x[i] * s[i] << " (SI, every digit)\n";
    std::cout << std::setprecision(10)
              << "  GAP: relaxed (" << (wasTight ? "tight" : "loose") << ") objective - best enumerated = "
              << std::showpos << fRelaxed - W.f << std::noshowpos << "  (" << fRelaxed << " - " << W.f << ")\n"
              << "  The relaxed value bounds nothing unless the relaxation found its global minimum, which\n"
              << "  nothing here proves; the gap is printed, not attributed.\n";

    //  FINAL REPLAY: the winner with its winning start (so it equals its row bit for bit).
    lastX_.assign(nC, 0.0);
    for (std::size_t i = 0; i < nC; ++i) lastX_[i] = W.x[i] * s[i];
    lastF_ = W.f;
    lastConverged_ = W.ipConverged;
    lastFeasible_  = W.feasible;
    csv << "best," << W.f << ",N=" << best->N << ",start=" << (best->won == 0 ? "A" : "B") << "\n"
        << "gap," << fRelaxed - W.f << ",,\n";
    {
        auto clone = Dictionary::fromFile(flowsheetDict_->sourceName());
        shapeFor(*best)(clone);
        for (std::size_t i = 0; i < nC; ++i) clone->setScalarAtPath(vars_[i].path, W.x[i] * s[i]);
        setStart(best->won);
        std::cout << "\n[replaying the best ordinary column with its winning start "
                  << (best->won == 0 ? "A (the relaxed profile)" : "B (the unit's own seed)") << "]\n";
        analytic::clearDesignRecords();
        analytic::setDesignRecording(true);
        SimulationResult finalResult;
        try { finalResult = simulator_(clone, StreamOverrides{}); }
        catch (...) { analytic::setDesignRecording(false); InternalStateIO::clearSeedOverride(); throw; }
        analytic::setDesignRecording(false);
        InternalStateIO::clearSeedOverride();
        ++ledger_.total;
        if (const std::string why = simulationFailure(finalResult); !why.empty())
            throw std::runtime_error(M + "the replay of the best ordinary column FAILED -- " + why);
        std::uint64_t fpReplay = 0;
        const auto it = analytic::designRecords().find(uname);
        const auto pit = finalResult.profiles.find(uname);
        if (it != analytic::designRecords().end() && pit != finalResult.profiles.end())
            fpReplay = columnFingerprint(it->second->s.outletValue, pit->second);
        std::cout << "  REPLAY fingerprint " << std::hex << std::setw(16) << std::setfill('0') << fpReplay
                  << ", its table row " << std::setw(16) << W.fp << std::dec << std::setfill(' ') << ": "
                  << (fpReplay == W.fp ? "IDENTICAL (bit for bit)" : "DIFFERENT -- the replay is not its row") << "\n";
        if (fpReplay != W.fp)
            throw std::runtime_error(M + "the replay differs from its table row (a pass/fail identity,"
                " C587 DESIGN 5 W0).");
        checkReplayClosure(finalResult);
        setFinalResult(finalResult);
        if (emitJson_) emitResultJson(std::cout, finalResult);
    }
    return lastConverged_ ? 0 : 1;
}

} // namespace Choupo
