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

#include "unitOperations/distillation/ColumnPhasePolicy.H"

#include <algorithm>
#include <cmath>
#include <cstddef>
#include <sstream>
#include <string>
#include <utility>
#include <vector>

namespace Choupo::columnPhasePolicy {

bool empty(const StageSet& s)
{
    return std::none_of(s.begin(), s.end(), [](char c) { return c != 0; });
}

int count(const StageSet& s)
{
    return static_cast<int>(std::count_if(s.begin(), s.end(), [](char c) { return c != 0; }));
}

std::string text(const StageSet& s, int base)
{
    std::ostringstream o;
    o << "{";
    bool first = true;
    for (std::size_t j = 0; j < s.size(); ++j)
        if (s[j]) { o << (first ? "" : ", ") << (static_cast<int>(j) + base); first = false; }
    o << "}";
    return o.str();
}

const char* name(Tm k)
{
    switch (k)
    {
        case Tm::unstable: return "unstable";
        case Tm::marginal: return "marginal";
        default:           return "stable";
    }
}

const char* name(End e)
{
    switch (e)
    {
        case End::accepted:        return "accepted";
        case End::notConverged:    return "not converged";
        case End::repeated:        return "repeated";
        case End::budgetExhausted: return "budget exhausted";
        case End::notInitialised:  return "not initialised";
        case End::liquidUnstable:  return "liquid unstable";
        default:                   return "structural split";
    }
}

const char* name(HandOff::From f)
{
    switch (f)
    {
        case HandOff::From::accepted:      return "accepted";
        case HandOff::From::lastConverged: return "last converged round";
        default:                           return "one-liquid iterate";
    }
}

scalar gapOf(const Candidate& c)
{
    scalar g = 0.0;
    const std::size_t n = std::min(c.xI.size(), c.xII.size());
    for (std::size_t i = 0; i < n; ++i) g = std::max(g, std::abs(c.xI[i] - c.xII[i]));
    return g;
}

namespace {

struct Visit { StageSet set; sVector start; int round; };

//  Same start vector: max-norm difference under repeatTol of each unknown's scale.
bool sameVector(const sVector& a, const sVector& b, const sVector& scale)
{
    if (a.size() != b.size()) return false;
    const bool given = (scale.size() == a.size());
    for (std::size_t i = 0; i < a.size(); ++i)
    {
        const scalar s = given ? std::abs(scale[i])
                               : std::max({scalar(1.0), std::abs(a[i]), std::abs(b[i])});
        if (!(std::abs(a[i] - b[i]) <= repeatTol * s)) return false;
    }
    return true;
}

std::string stageLine(int stage, const Verdict& v)
{
    std::ostringstream o;
    o << "stage " << stage << " (" << name(v.kind) << ", tm " << v.tm << ")";
    return o.str();
}

std::string changeText(const Round& r, int base)
{
    std::ostringstream o;
    bool first = true;
    for (const auto& e : r.entering)
    {
        o << (first ? "" : "; ") << "stage " << (e.stage + base) << " enters (" << name(e.verdict.kind)
          << ", tm " << e.verdict.tm << ", beta " << e.pair.beta << ", gap " << gapOf(e.pair) << ")";
        first = false;
    }
    for (const auto& x : r.leaving)
    {
        o << (first ? "" : "; ") << "stage " << (x.stage + base) << " leaves (" << name(x.verdict.kind)
          << ", tm " << x.verdict.tm << ", beta " << x.beta << ")";
        first = false;
    }
    return first ? std::string("no change") : o.str();
}

}   // namespace

Outcome Policy::run(const Problem& p, const StageSet& set0, const sVector& start0)
{
    const std::size_t N = static_cast<std::size_t>(p.nStages);
    if (left_.size() != N) left_.assign(N, 0);

    Outcome out;
    out.firstRound = static_cast<int>(rounds_.size());

    StageSet S = set0;
    S.resize(N, 0);
    sVector start = start0;
    std::vector<Visit> history;
    bool firstSolve = true;
    bool allowPT    = true;

    auto finish = [&](End e, const std::string& msg) -> Outcome
    {
        out.end     = e;
        out.message = "column phase policy (" + p.name + "): " + msg;
        out.nRounds = static_cast<int>(rounds_.size()) - out.firstRound;
        return out;
    };
    auto never = [&](std::size_t j) { return j < p.neverEnters.size() && p.neverEnters[j]; };

    for (;;)
    {
        history.push_back({S, start, static_cast<int>(rounds_.size())});
        const SolveResult r = p.solve(S, start, allowPT);
        ++counts_.solves;
        if (r.usedPseudoTransient) allowPT = false;

        rounds_.emplace_back();
        const std::size_t iRound = rounds_.size() - 1;
        {
            Round& rd = rounds_.back();
            rd.problem = p.name; rd.set = S; rd.converged = r.converged;
            rd.residualEvals = r.residualEvals;
        }
        out.set = S; out.u = r.u;
        out.overall.clear(); out.marginal.clear();
        if (empty(S)) { out.haveOneLiquid = true; out.oneLiquidU = r.u; }
        if (r.converged) { out.anyConverged = true; out.convergedSet = S; out.convergedU = r.u; }

        std::vector<Entry> entering;
        std::vector<Exit>  leaving;

        if (r.converged || (firstSolve && empty(S)))
        {
            //  ---- verdicts: acceptance of the split stages, entry of the others
            const std::vector<Verdict> ov = p.overall(S, r.u);
            out.overall = ov;

            if (r.converged)
                for (std::size_t j = 0; j < N; ++j)
                {
                    if (!S[j]) continue;
                    const auto lv = p.liquids(r.u, static_cast<int>(j));
                    //  the published verdict of a split stage is its worse liquid's, never the
                    //  overall composition's (which lies in the gap and re-flags itself)
                    out.overall[j] = (lv.first.tm <= lv.second.tm) ? lv.first : lv.second;
                    if (lv.first.kind == Tm::unstable || lv.second.kind == Tm::unstable)
                    {
                        const bool I = (lv.first.kind == Tm::unstable);
                        std::ostringstream o;
                        o << "REFUSED: liquid " << (I ? "I" : "II") << " of stage " << (static_cast<int>(j) + stageBase_)
                          << " is itself unstable (tm " << (I ? lv.first.tm : lv.second.tm)
                          << "): a third liquid, or a pair that is not the stable one; not built."
                             "  Set " << text(S, stageBase_) << ".";
                        return finish(End::liquidUnstable, o.str());
                    }
                }

            std::vector<int> structural, notInit, marginal;
            for (std::size_t j = 0; j < N; ++j)
            {
                if (S[j] || j >= ov.size()) continue;
                const Verdict& v = ov[j];
                if (v.kind == Tm::stable) continue;
                if (never(j))
                {
                    if (v.kind == Tm::unstable) structural.push_back(static_cast<int>(j));
                    else                        marginal.push_back(static_cast<int>(j));
                    continue;
                }
                //  the one bit of memory: left by the pinned exit, no marginal re-entry
                if (v.kind == Tm::marginal && left_[j]) { marginal.push_back(static_cast<int>(j)); continue; }

                const Candidate c = p.initialise(r.u, static_cast<int>(j), v);
                if (v.kind == Tm::unstable)
                {
                    if (c.ok) entering.push_back({static_cast<int>(j), v, c});
                    else      notInit.push_back(static_cast<int>(j));
                }
                else if (c.ok && gapOf(c) > confirmGap)
                    entering.push_back({static_cast<int>(j), v, c});
                else
                    marginal.push_back(static_cast<int>(j));
            }
            rounds_[iRound].marginal       = marginal;
            rounds_[iRound].notInitialised = notInit;
            out.marginal = marginal;

            if (entering.empty())
            {
                std::ostringstream o;
                if (!notInit.empty())
                {
                    o << "FAILED: no stage could be initialised as two liquids.  Unstable and"
                         " without a polished pair:";
                    for (int j : notInit) o << " " << stageLine(j + stageBase_, ov[static_cast<std::size_t>(j)]) << ";";
                    o << " set " << text(S, stageBase_) << ".";
                    return finish(End::notInitialised, o.str());
                }
                if (!r.converged)
                {
                    o << "FAILED: the one-liquid solve did not converge and no stage of its"
                         " iterate enters; set " << text(S, stageBase_) << ".";
                    return finish(End::notConverged, o.str());
                }
                if (!structural.empty())
                {
                    o << "REFUSED: a stage that cannot carry two liquids splits (the reboiler or"
                         " the stage above it):";
                    for (int j : structural) o << " " << stageLine(j + stageBase_, ov[static_cast<std::size_t>(j)]) << ";";
                    o << " set " << text(S, stageBase_) << ".";
                    return finish(End::structuralSplit, o.str());
                }
                o << "ACCEPTED: converged, no stage unstable; set " << text(S, stageBase_) << " ("
                  << count(S) << " of " << N << " stages carry two liquids)";
                if (!marginal.empty())
                {
                    o << "; MARGINAL and kept as one liquid: stage";
                    for (int j : marginal) o << " " << (j + stageBase_);
                }
                o << ".  One stable solution found from this start; no uniqueness is claimed.";
                return finish(End::accepted, o.str());
            }
        }
        else
        {
            //  ---- the pinned exit, on a solve that did not converge
            std::ostringstream o;
            if (empty(S))
            {
                o << "FAILED: not converged as one liquid (set {}).";
                if (out.anyConverged) o << "  Last converged set " << text(out.convergedSet, stageBase_) << ".";
                return finish(End::notConverged, o.str());
            }
            const std::vector<scalar>  b  = p.beta(S, r.u);
            const std::vector<Verdict> ov = p.overall(S, r.u);
            std::vector<Exit> pinned;
            for (std::size_t j = 0; j < N; ++j)
            {
                if (!S[j] || j >= b.size() || j >= ov.size()) continue;
                if (std::min(b[j], scalar(1.0) - b[j]) < pinThreshold)
                    pinned.push_back({static_cast<int>(j), ov[j], b[j]});
            }
            rounds_[iRound].pinned = pinned;
            for (const auto& x : pinned)
                if (x.verdict.kind != Tm::unstable) leaving.push_back(x);

            if (leaving.empty())
            {
                o << "FAILED: not converged with set " << text(S, stageBase_) << " and no pinned stage may leave";
                if (pinned.empty())
                    o << " (no stage is pinned at min(beta, 1 - beta) < " << pinThreshold << ").";
                else
                {
                    ++counts_.failedWithPinnedStage;
                    o << "; pinned and still unstable on the overall composition:";
                    for (const auto& x : pinned)
                        o << " " << stageLine(x.stage + stageBase_, x.verdict) << " beta " << x.beta << ";";
                }
                o << "  Last converged set "
                  << (out.anyConverged ? text(out.convergedSet, stageBase_) : std::string("none")) << ".";
                return finish(End::notConverged, o.str());
            }
            ++counts_.roundsEndedByPinnedExit;
            rounds_[iRound].pinnedExit = true;
            for (const auto& x : leaving) left_[static_cast<std::size_t>(x.stage)] = 1;
        }

        //  ---- every change applied at once
        StageSet S2 = S;
        for (const auto& e : entering) S2[static_cast<std::size_t>(e.stage)] = 1;
        for (const auto& x : leaving)  S2[static_cast<std::size_t>(x.stage)] = 0;
        rounds_[iRound].entering = entering;
        rounds_[iRound].leaving  = leaving;
        const sVector start2 = p.restart(S, S2, r.u, entering, leaving);

        for (const Visit& v : history)
        {
            if (v.set != S2 || !sameVector(v.start, start2, p.scale)) continue;
            std::ostringstream o;
            o << "FAILED: the set " << text(S2, stageBase_) << " from the same start state was already solved"
                 " (round " << (v.round - out.firstRound + 1) << " of this problem); solving it again"
                 " would repeat that solve.  Changes between the two visits:";
            for (std::size_t k = static_cast<std::size_t>(v.round); k < rounds_.size(); ++k)
                o << " [round " << (static_cast<int>(k) - out.firstRound + 1) << ": "
                  << changeText(rounds_[k], stageBase_) << "]";
            return finish(End::repeated, o.str());
        }
        if (budgetLeft_ <= 0)
        {
            ++counts_.budgetsExhausted;
            std::ostringstream o;
            o << "FAILED: the budget of " << budget_ << " set changes per column solve is spent"
                 " (seed and fullMESH together).  Still changing: " << changeText(rounds_[iRound], stageBase_)
              << "; set " << text(S, stageBase_) << ".";
            return finish(End::budgetExhausted, o.str());
        }
        --budgetLeft_;
        ++counts_.setChanges;
        S = S2;
        start = start2;
        firstSolve = false;
    }
}

HandOff Policy::handOff(const Outcome& seed)
{
    HandOff h;
    if (seed.end == End::accepted)
    {
        h.from = HandOff::From::accepted;
        h.set = seed.set; h.u = seed.u; h.announced = false;
    }
    else if (seed.anyConverged)
    {
        h.from = HandOff::From::lastConverged;
        h.set = seed.convergedSet; h.u = seed.convergedU; h.announced = true;
        h.note = "the seed's phase policy ended '" + std::string(name(seed.end))
               + "'; the rigorous solve starts from the seed's last converged round, set "
               + text(seed.convergedSet, stageBase_) + ".  The verdict is the rigorous solve's.";
    }
    else
    {
        h.from = HandOff::From::oneLiquid;
        h.set.assign(seed.set.size(), 0);
        if (seed.haveOneLiquid) h.u = seed.oneLiquidU;
        h.announced = true;
        h.note = "the seed's phase policy ended '" + std::string(name(seed.end))
               + "' with no converged round; the rigorous solve starts from the seed's one-liquid"
                 " iterate with no split stage.  The verdict is the rigorous solve's.";
    }
    budgetLeft_ = std::max(budgetLeft_, 1);
    return h;
}

std::string Policy::report() const
{
    std::ostringstream o;
    o << "  [phase policy] budget " << budget_ << " set changes per column solve (" << budgetLeft_
      << " left); pinned at min(beta, 1 - beta) < " << pinThreshold
      << "; a marginal stage enters when its polished pair differs by more than " << confirmGap
      << "; a start repeats within " << repeatTol << " of the unknown's scale\n";
    int k = 0;
    for (const Round& r : rounds_)
    {
        o << "  [phase policy] round " << ++k << " (" << r.problem << "): set " << text(r.set, stageBase_)
          << ", " << (r.converged ? "converged" : "NOT converged") << ", " << r.residualEvals
          << " residual evaluations; " << (r.pinnedExit ? "pinned exit: " : "") << changeText(r, stageBase_);
        if (!r.marginal.empty())
        {
            o << "; marginal, kept as one liquid: stage";
            for (int j : r.marginal) o << " " << (j + stageBase_);
        }
        if (!r.notInitialised.empty())
        {
            o << "; unstable and not initialised this round: stage";
            for (int j : r.notInitialised) o << " " << (j + stageBase_);
        }
        o << "\n";
    }
    o << "  [phase policy] counts: " << counts_.solves << " solve(s), " << counts_.setChanges
      << " set change(s); rounds ended by the pinned exit " << counts_.roundsEndedByPinnedExit
      << "; solves failed with a pinned stage that could not leave " << counts_.failedWithPinnedStage
      << "; budgets exhausted " << counts_.budgetsExhausted << "\n";
    return o.str();
}

}
