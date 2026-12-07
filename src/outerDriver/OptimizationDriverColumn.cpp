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
    this slice: the warm-start fallback that could change branch
    (DistillationColumn.cpp:1652-1657) cannot occur).  Gradients from the
    column's analytic view (ColumnAnalytic, recorded as a value by
    analytic::designRecording): d outlet / d design = G_s dState + G_design,
    the share columns of J_design in closed form, the State block
    differenced (ColumnAnalytic.H).  A trial whose column does not
    converge, or whose view refuses its regime (two liquids on a stage, a
    homotopy not at its end), is a FAILED evaluation, said on its line.
    Hessian: the damped BFGS of solver/ip/DampedBFGS.H.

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
#include "streams/StreamOverrides.H"
#include "unitOperations/analytic/ChainJacobian.H"

#include <algorithm>
#include <cmath>
#include <deque>
#include <fstream>
#include <functional>
#include <iomanip>
#include <iostream>
#include <map>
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
    std::size_t viewCalls = 0;
};

class ColumnNLP : public solver::NLPProblem
{
public:
    using Fn = std::function<Eval(const sVector&)>;
    ColumnNLP(Fn f, sVector x0, sVector lo, sVector hi, sVector cL, sVector cU,
              std::vector<std::string> varNames, std::vector<std::string> rowNames)
      : f_(std::move(f)), x0_(std::move(x0)), lo_(std::move(lo)), hi_(std::move(hi)),
        cL_(std::move(cL)), cU_(std::move(cU)),
        varNames_(std::move(varNames)), rowNames_(std::move(rowNames)), bfgs_(x0_.size()) {}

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
        W = bfgs_.update(xc, e.gradF, e.J, sigma, lambda);
        return true;
    }
    bool hasExactHessian() const override { return true; }
    std::string hessianKind() const override
    { return "damped BFGS approximation (Powell 1978) from the analytic view's gradients;"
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

private:
    sVector clip(const sVector& x) const
    {
        sVector c = x;
        for (std::size_t i = 0; i < c.size(); ++i) c[i] = std::min(hi_[i], std::max(lo_[i], c[i]));
        return c;
    }
    Fn f_;
    sVector x0_, lo_, hi_, cL_, cU_;
    std::vector<std::string> varNames_, rowNames_;
    mutable std::deque<std::pair<sVector, Eval>> cache_;
    mutable std::vector<Iterate> iterates_;
    mutable solver::DampedBFGS bfgs_;
};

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
    const std::size_t nRows = nShareEq + eqDecl.size() + cum.size() + inDecl.size();

    auto normalised = [&](const ShareGroup& g, const sVector& x)
    {
        sVector c(g.stage.size());
        if (!g.variable) { c = g.start; return c; }
        scalar S = 0.0;
        for (std::size_t m = 0; m < c.size(); ++m) S += x[g.first + m];
        for (std::size_t m = 0; m < c.size(); ++m) c[m] = x[g.first + m] / S;
        return c;
    };

    auto evaluate = [&](const sVector& x) -> Eval
    {
        Eval E;
        auto clone = Dictionary::fromFile(flowsheetDict_->sourceName());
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
    for (const auto& c : constraints_) conResp.push_back(resolve(c.path));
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
        ColumnNLP nlp(evaluate, xs, lo, hi, cL, cU, varNames, rowNames);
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
                  << " column solves; BFGS " << nlp.bfgs().updates() << " updates, "
                  << nlp.bfgs().damped() << " damped, " << nlp.bfgs().skipped() << " skipped\n";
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
    std::cout << "  The relaxed optimum is a local one; nothing here proves it global, and the integer\n"
                 "  neighbourhood around it (C587 S-B4b) is not built in this slice.\n"
              << "============================================\n";

    lastX_.assign(nC, 0.0);
    for (std::size_t i = 0; i < nC; ++i) lastX_[i] = xF[i] * s[i];
    lastF_ = eF.ok ? ((objSense_ == Sense::Maximise) ? -eF.f : eF.f) : 0.0;
    lastConverged_ = Rt.converged();
    lastFeasible_  = Rt.constraintViolation <= 1.0e-6;
    std::ofstream csv(reportFile_);
    const scalar sgU = (objSense_ == Sense::Maximise) ? -1.0 : 1.0;   // the user's objective = sg * f
    csv << std::setprecision(12) << "step,objective,kktError,iterations\n"
        << "loose," << sgU * Rl.objective << "," << Rl.kktError << "," << Rl.iterations << "\n";
    if (tight) csv << "tight," << sgU * Rt.objective << "," << Rt.kktError << "," << Rt.iterations << "\n";

    //  Replay: the relaxed column itself, its shares written into the case.
    {
        auto clone = Dictionary::fromFile(flowsheetDict_->sourceName());
        for (std::size_t i = 0; i < nC; ++i) clone->setScalarAtPath(vars_[i].path, lastX_[i]);
        for (const auto& g : groups)
        {
            const sVector c = normalised(g, xF);
            for (std::size_t m = 0; m < c.size(); ++m) clone->setScalarAtPath(g.dictPath[m], c[m]);
        }
        std::cout << "\n[replaying the relaxed column]\n";
        auto finalResult = simulator_(clone, StreamOverrides{});
        if (const std::string why = simulationFailure(finalResult); !why.empty())
            throw std::runtime_error(M + "the replay of the relaxed answer FAILED -- " + why);
        checkReplayClosure(finalResult);
        setFinalResult(finalResult);
        if (emitJson_) emitResultJson(std::cout, finalResult);
    }
    return lastConverged_ ? 0 : 1;
}

} // namespace Choupo
