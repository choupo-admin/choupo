// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
//  C566 S11: the outer phase policy of a column (which stages carry two liquids) as a machine,
//  built against SCRIPTED problems alone: no thermodynamics, no column.  Every verdict, lever
//  fraction and polished pair below is an input of the script; the test holds the DECISIONS.
//   (A) no unstable stage: one solve of the EMPTY (unpadded) set, accepted, nothing initialised;
//   (B) several stages enter at once, in one set change;
//   (C) a marginal stage enters only when its polished pair is distinct (gap > confirmGap);
//       an unconfirmed one stays one liquid and is announced;
//   (D) the pinned exit: a pinned stage whose overall liquid is not unstable leaves on a stalled
//       solve; the one bit of memory then refuses its marginal re-entry; it re-enters on unstable,
//       and coming back to an earlier SET from another state is not a repetition;
//   (E) the chatter case of the review: entered on tm < -1e-3 with a tiny fraction, the stage does
//       NOT leave (converged: it stands; stalled and still unstable: failed, counted);
//   (F) a repeated (set, start vector) fails by name with the changes between the two visits;
//   (G) the budget of set changes is spent: failed by name, counted;
//   (H) the three seed-to-fullMESH hand-offs, one budget for both, at least one change granted;
//   (I) named refusals: a liquid of a split stage unstable; a stage that is never entered splits;
//       no stage could be initialised; one stage not initialised while another enters;
//   (J) the pseudo-transient fallback is allowed at most once per problem.
//  Build and run from the repository root (one line):
//    g++ -std=c++17 -O1 -Wall -Wextra -Wpedantic -Isrc test/column_phase_policy_check.cpp
//        src/unitOperations/distillation/ColumnPhasePolicy.cpp -o /tmp/column_phase_policy_check
//    /tmp/column_phase_policy_check
#include "unitOperations/distillation/ColumnPhasePolicy.H"

#include <cstddef>
#include <cstdio>
#include <functional>
#include <initializer_list>
#include <string>
#include <utility>
#include <vector>

using namespace Choupo;
namespace cpp = Choupo::columnPhasePolicy;

static int fails = 0;
static void check(bool ok, const std::string& what)
{
    std::printf("%s %s\n", ok ? "PASS" : "FAIL", what.c_str());
    if (!ok) ++fails;
}
static bool has(const std::string& s, const char* part) { return s.find(part) != std::string::npos; }

static const int N = 8;                                   // stages 0 .. 7; 6 and 7 are never entered
static const cpp::Verdict stable   {cpp::Tm::stable,    0.0};
static const cpp::Verdict marginal {cpp::Tm::marginal, -1.0e-5};
static const cpp::Verdict unstable {cpp::Tm::unstable, -2.0e-3};

//  The scripted column.  The packed vector is {level x N} for the empty set and
//  {level x N, beta x N} for a padded one.  A solve returns its start with `level` set by the
//  script (the "profile") and the betas the script asks for.
struct Script
{
    int nSolves = 0, nInit = 0;
    std::vector<cpp::StageSet> setsSolved;
    std::vector<std::size_t>   startSizes;
    std::vector<char>          ptAllowed;
    //  per solve (1-based ordinal): converged?  profile level; pinned betas
    std::function<bool(int)>   converged = [](int) { return true; };
    std::function<double(int)> level     = [](int) { return 1.0; };
    std::function<void(int, sVector&)> pin = [](int, sVector&) {};
    std::function<bool(int)>   usedPT    = [](int) { return false; };
    //  verdicts on the overall liquids after solve k, for the set it was solved with
    std::function<std::vector<cpp::Verdict>(int, const cpp::StageSet&)> overall =
        [](int, const cpp::StageSet&) { return std::vector<cpp::Verdict>(N, stable); };
    std::function<std::pair<cpp::Verdict, cpp::Verdict>(int, int)> liquids =
        [](int, int) { return std::make_pair(stable, stable); };
    std::function<cpp::Candidate(int)> pair = [](int)
    {
        cpp::Candidate c; c.ok = true; c.xI = {0.9, 0.1}; c.xII = {0.1, 0.9}; c.beta = 0.3; return c;
    };

    cpp::Problem problem(const std::string& name)
    {
        cpp::Problem p;
        p.name = name; p.nStages = N;
        p.neverEnters.assign(N, 0); p.neverEnters[N - 2] = 1; p.neverEnters[N - 1] = 1;
        p.solve = [this](const cpp::StageSet& s, const sVector& start, bool allowPT)
        {
            ++nSolves;
            setsSolved.push_back(s); startSizes.push_back(start.size()); ptAllowed.push_back(allowPT);
            cpp::SolveResult r;
            r.u = start;
            for (int j = 0; j < N; ++j) r.u[j] = level(nSolves);
            if (!cpp::empty(s)) pin(nSolves, r.u);
            r.converged = converged(nSolves);
            r.residualEvals = 100 * nSolves;
            r.usedPseudoTransient = usedPT(nSolves);
            return r;
        };
        p.overall = [this](const cpp::StageSet& s, const sVector&) { return overall(nSolves, s); };
        p.beta = [](const cpp::StageSet&, const sVector& u)
        { return std::vector<scalar>(u.begin() + N, u.end()); };
        p.liquids = [this](const sVector&, int j) { return liquids(nSolves, j); };
        p.initialise = [this](const sVector&, int j, const cpp::Verdict&) { ++nInit; return pair(j); };
        p.restart = [](const cpp::StageSet&, const cpp::StageSet& to, const sVector& u,
                       const std::vector<cpp::Entry>& in, const std::vector<cpp::Exit>& outv)
        {
            sVector v(u.begin(), u.begin() + N);
            if (cpp::empty(to)) return v;                                // back to the base problem
            v.resize(2 * N, 0.0);
            if (u.size() == 2 * N) for (int j = 0; j < N; ++j) v[N + j] = u[N + j];
            for (const auto& e : in)   v[N + e.stage] = e.pair.beta;
            for (const auto& x : outv) v[N + x.stage] = 0.0;
            return v;
        };
        return p;
    }
};

static cpp::StageSet setOf(std::initializer_list<int> stages)
{
    cpp::StageSet s(N, 0);
    for (int j : stages) s[j] = 1;
    return s;
}
static std::vector<cpp::Verdict> verdicts(std::initializer_list<int> stages, const cpp::Verdict& v)
{
    std::vector<cpp::Verdict> o(N, stable);
    for (int j : stages) o[j] = v;
    return o;
}
static const sVector start0(N, 0.5);

int main()
{
    //  (A) nothing unstable: the one-liquid column, untouched
    {
        Script s; cpp::Policy pol;
        const auto out = pol.run(s.problem("seed"), cpp::StageSet(N, 0), start0);
        check(out.end == cpp::End::accepted && s.nSolves == 1 && pol.counts().setChanges == 0,
              "A: no unstable stage -> accepted after ONE solve, no set change");
        check(cpp::empty(s.setsSolved[0]) && s.startSizes[0] == std::size_t(N) && s.nInit == 0,
              "A: that solve is the EMPTY set on the unpadded vector; nothing initialised");
        check(has(out.message, "no uniqueness is claimed"), "A: the accepted verdict promises no uniqueness");
    }
    //  (B) three stages enter at once
    {
        Script s; cpp::Policy pol;
        s.overall = [](int, const cpp::StageSet& set)
        { return cpp::empty(set) ? verdicts({3, 4, 5}, unstable) : verdicts({}, stable); };
        const auto out = pol.run(s.problem("seed"), cpp::StageSet(N, 0), start0);
        check(out.end == cpp::End::accepted && out.set == setOf({3, 4, 5}), "B: stages 3, 4, 5 are the accepted set");
        check(s.nSolves == 2 && pol.counts().setChanges == 1 && pol.budgetLeft() == cpp::setChangeBudget - 1,
              "B: they entered at once: 2 solves, ONE set change");
        check(s.startSizes[1] == std::size_t(2 * N), "B: the first entry re-packs to the padded vector");
        check(pol.rounds()[0].entering.size() == 3 && pol.rounds()[0].entering[0].pair.beta == 0.3,
              "B: each entry carries its POLISHED lever fraction");
        std::printf("%s", pol.report().c_str());
    }
    //  (C) marginal: confirmed (stage 2) and not (stage 5)
    {
        Script s; cpp::Policy pol;
        s.overall = [](int, const cpp::StageSet& set)
        { return cpp::empty(set) ? verdicts({2, 5}, marginal) : verdicts({5}, marginal); };
        s.pair = [](int j)
        {
            cpp::Candidate c; c.ok = true; c.beta = 0.4;
            if (j == 2) { c.xI = {0.9, 0.1};       c.xII = {0.1, 0.9}; }           // gap 0.8
            else        { c.xI = {0.5004, 0.4996}; c.xII = {0.4999, 0.5001}; }     // gap 5e-4
            return c;
        };
        const auto out = pol.run(s.problem("seed"), cpp::StageSet(N, 0), start0);
        check(out.end == cpp::End::accepted && out.set == setOf({2}),
              "C: the marginal stage with a distinct polished pair (gap 0.8) entered");
        check(out.marginal == std::vector<int>{5} && has(out.message, "MARGINAL and kept as one liquid: stage 5"),
              "C: the marginal stage with gap 5e-4 < confirmGap stays one liquid, announced");
        std::printf("%s", pol.report().c_str());
    }
    //  (D) pinned exit, the memory bit, re-entry on unstable
    {
        Script s; cpp::Policy pol;
        s.level     = [](int k) { return 1.0 + 0.1 * k; };
        s.converged = [](int k) { return k != 2; };
        s.pin       = [](int k, sVector& u) { if (k == 2) u[N + 4] = 5.0e-5; };
        s.overall   = [](int k, const cpp::StageSet&)
        { return verdicts({4}, k == 4 ? unstable : marginal); };
        s.pair      = [](int) { cpp::Candidate c; c.ok = true; c.xI = {0.8, 0.2}; c.xII = {0.2, 0.8}; c.beta = 0.01; return c; };
        //  solve 1 {} converged, 4 marginal confirmed -> enters; solve 2 {4} stalls pinned, 4 not
        //  unstable -> leaves; solve 3 {} converged, 4 marginal -> NOT re-entered
        auto p = s.problem("seed");
        const auto out = pol.run(p, cpp::StageSet(N, 0), start0);
        check(out.end == cpp::End::accepted && cpp::empty(out.set) && s.nSolves == 3,
              "D: the pinned stage left on the stalled solve and the one-liquid column was accepted");
        check(pol.counts().roundsEndedByPinnedExit == 1 && pol.rounds()[1].pinnedExit
              && pol.rounds()[1].leaving.size() == 1 && pol.rounds()[1].leaving[0].stage == 4,
              "D: one round ended by the pinned exit (stage 4, beta 5e-5 < pinThreshold)");
        check(s.nInit == 1 && pol.leftByPinnedExit()[4] == 1 && out.marginal == std::vector<int>{4},
              "D: the memory bit: marginal after leaving -> not initialised again, announced marginal");
        //  the same column solve goes on (fullMESH): stage 4 is now UNSTABLE -> it re-enters
        const auto out2 = pol.run(s.problem("fullMESH"), cpp::StageSet(N, 0), out.u);
        check(out2.end == cpp::End::accepted && out2.set == setOf({4}) && s.nInit == 2,
              "D: the bit lasts the whole column solve, and a stage that left re-enters on `unstable`");
        std::printf("%s", pol.report().c_str());
    }
    {
        //  solve 1 {} 4 unstable -> enters; solve 2 {4} stalls pinned, not unstable -> leaves;
        //  solve 3 {} (another profile) 4 unstable -> enters: the SET {4} again, from another state
        Script s; cpp::Policy pol;
        s.level     = [](int k) { return 1.0 + 0.1 * k; };
        s.converged = [](int k) { return k != 2; };
        s.pin       = [](int k, sVector& u) { if (k == 2) u[N + 4] = 5.0e-5; };
        s.overall   = [](int k, const cpp::StageSet&) { return verdicts({4}, k == 2 ? stable : unstable); };
        const auto out = pol.run(s.problem("seed"), cpp::StageSet(N, 0), start0);
        check(out.end == cpp::End::accepted && out.set == setOf({4}) && s.nSolves == 4
              && pol.counts().setChanges == 3,
              "D: coming back to an earlier SET from another state is NOT a repetition");
    }
    //  (E) the chatter case: tm < -1e-3 with a tiny fraction
    {
        Script s; cpp::Policy pol;
        s.overall = [](int, const cpp::StageSet&) { return verdicts({4}, unstable); };
        s.pair    = [](int) { cpp::Candidate c; c.ok = true; c.xI = {0.999, 0.001}; c.xII = {0.001, 0.999}; c.beta = 5.0e-7; return c; };
        const auto out = pol.run(s.problem("seed"), cpp::StageSet(N, 0), start0);
        check(out.end == cpp::End::accepted && out.set == setOf({4}) && s.nSolves == 2
              && pol.counts().roundsEndedByPinnedExit == 0,
              "E: converged with beta 5e-7: the stage STANDS (a converged split stage never leaves)");
    }
    {
        Script s; cpp::Policy pol;
        s.overall   = [](int, const cpp::StageSet&) { return verdicts({4}, unstable); };
        s.pair      = [](int) { cpp::Candidate c; c.ok = true; c.xI = {0.999, 0.001}; c.xII = {0.001, 0.999}; c.beta = 5.0e-7; return c; };
        s.converged = [](int k) { return k == 1; };
        const auto out = pol.run(s.problem("seed"), cpp::StageSet(N, 0), start0);
        check(out.end == cpp::End::notConverged && out.set == setOf({4}) && s.nSolves == 2,
              "E: stalled, pinned (beta 5e-7) and still unstable: the stage does NOT leave; not converged");
        check(pol.counts().failedWithPinnedStage == 1 && pol.counts().roundsEndedByPinnedExit == 0
              && has(out.message, "stage 4 (unstable") && has(out.message, "Last converged set {}"),
              "E: counted as a solve failed with a pinned stage; the stage and the last converged set named");
        std::printf("%s\n", out.message.c_str());
    }
    //  (F) repetition: the profile never moves, the exit brings back (set {}, the same start)
    {
        Script s; cpp::Policy pol;
        s.level     = [](int) { return 0.5; };                        // = start0: the start is the solution
        s.converged = [](int k) { return k == 1; };
        s.pin       = [](int k, sVector& u) { if (k == 2) u[N + 4] = 1.0 - 2.0e-5; };
        s.overall   = [](int k, const cpp::StageSet&) { return verdicts({4}, k == 1 ? unstable : stable); };
        const auto out = pol.run(s.problem("seed"), cpp::StageSet(N, 0), start0);
        check(out.end == cpp::End::repeated && s.nSolves == 2,
              "F: (set {}, same start vector) again -> FAILED as a repetition, not solved a third time");
        check(has(out.message, "stage 4 enters") && has(out.message, "stage 4 leaves")
              && has(out.message, "already solved"),
              "F: the failure names the stages that changed between the two visits, with tm and beta");
        std::printf("%s\n", out.message.c_str());
    }
    //  (G) budget: stage 4 enters and leaves for ever while the profile drifts
    {
        Script s; cpp::Policy pol;
        s.level     = [](int k) { return 1.0 + 0.1 * k; };
        s.converged = [](int k) { return k % 2 == 1; };
        s.pin       = [](int k, sVector& u) { if (k % 2 == 0) u[N + 4] = 2.0e-5; };
        s.overall   = [](int k, const cpp::StageSet&) { return verdicts({4}, k % 2 == 1 ? unstable : stable); };
        const auto out = pol.run(s.problem("seed"), cpp::StageSet(N, 0), start0);
        check(out.end == cpp::End::budgetExhausted && pol.counts().setChanges == cpp::setChangeBudget
              && s.nSolves == cpp::setChangeBudget + 1 && pol.budgetLeft() == 0,
              "G: 8 set changes made, the ninth refused: budget exhausted");
        check(pol.counts().budgetsExhausted == 1 && has(out.message, "budget of 8 set changes")
              && has(out.message, "Still changing: stage 4 enters"),
              "G: failed by name, the stage still changing listed, counted");
        std::printf("%s\n%s", out.message.c_str(), pol.report().c_str());
        //  (H, budget) the hand-off grants the fullMESH at least one change
        const auto h = pol.handOff(out);
        check(pol.budgetLeft() == 1, "H: a spent budget still leaves the fullMESH ONE set change");
        check(h.from == cpp::HandOff::From::lastConverged && cpp::empty(h.set) && h.announced,
              "H: seed not accepted, a round converged -> its last converged state and set, announced");
    }
    //  (H) the three hand-offs
    {
        Script s; cpp::Policy pol;                                    // accepted with a set
        s.overall = [](int, const cpp::StageSet& set)
        { return cpp::empty(set) ? verdicts({3, 4, 5}, unstable) : verdicts({}, stable); };
        const auto seed = pol.run(s.problem("seed"), cpp::StageSet(N, 0), start0);
        const auto h = pol.handOff(seed);
        check(h.from == cpp::HandOff::From::accepted && h.set == setOf({3, 4, 5}) && h.u == seed.u && !h.announced,
              "H: seed accepted -> the seed's state and set, not announced");
        Script f;                                                     // the fullMESH goes on, one budget
        f.overall = [](int k, const cpp::StageSet&) { return k == 1 ? verdicts({2}, unstable) : verdicts({}, stable); };
        sVector fs(2 * N, 0.7); for (int j = 0; j < N; ++j) fs[N + j] = h.set[j] ? 0.3 : 0.0;
        const auto full = pol.run(f.problem("fullMESH"), h.set, fs);
        check(full.end == cpp::End::accepted && full.set == setOf({2, 3, 4, 5})
              && pol.budgetLeft() == cpp::setChangeBudget - 2 && f.setsSolved[0] == setOf({3, 4, 5}),
              "H: the fullMESH starts at the handed set and spends the SAME budget (6 of 8 left)");
        std::printf("%s", pol.report().c_str());
    }
    {
        Script s; cpp::Policy pol;                                    // converged at {3}, then lost
        s.level     = [](int k) { return 1.0 + 0.1 * k; };
        s.converged = [](int k) { return k <= 2; };
        s.overall   = [](int k, const cpp::StageSet&)
        { return k == 1 ? verdicts({3}, unstable) : verdicts({5}, unstable); };
        const auto seed = pol.run(s.problem("seed"), cpp::StageSet(N, 0), start0);
        const auto h = pol.handOff(seed);
        check(seed.end == cpp::End::notConverged && seed.set == setOf({3, 5})
              && pol.counts().failedWithPinnedStage == 0,
              "H: the seed failed at {3, 5} with no pinned stage (not counted as a pinned failure)");
        check(h.from == cpp::HandOff::From::lastConverged && h.set == setOf({3}) && h.u == seed.convergedU
              && h.u != seed.u && h.announced && has(h.note, "set {3}"),
              "H: -> the last CONVERGED round's state and set {3}, never the unconverged split state; announced");
        std::printf("%s\n", h.note.c_str());
    }
    {
        Script s; cpp::Policy pol;                                    // nothing ever converged
        s.converged = [](int) { return false; };
        const auto seed = pol.run(s.problem("seed"), cpp::StageSet(N, 0), start0);
        const auto h = pol.handOff(seed);
        check(seed.end == cpp::End::notConverged && !seed.anyConverged && s.nSolves == 1,
              "H: a failed first solve with no stage entering -> not converged");
        check(h.from == cpp::HandOff::From::oneLiquid && cpp::empty(h.set) && h.u == seed.oneLiquidU && h.announced,
              "H: no round converged -> the one-liquid iterate, empty set, announced");
    }
    {
        Script s; cpp::Policy pol;                    // entry on the iterate a failed FIRST solve leaves
        s.converged = [](int k) { return k != 1; };
        s.overall   = [](int k, const cpp::StageSet&) { return k == 1 ? verdicts({3}, unstable) : verdicts({}, stable); };
        const auto out = pol.run(s.problem("seed"), cpp::StageSet(N, 0), start0);
        check(out.end == cpp::End::accepted && out.set == setOf({3}) && s.nSolves == 2,
              "H: entry is also taken on the iterate a failed FIRST one-liquid solve leaves");
    }
    //  (I) named refusals
    {
        Script s; cpp::Policy pol;
        s.overall = [](int, const cpp::StageSet& set) { return cpp::empty(set) ? verdicts({3}, unstable) : verdicts({}, stable); };
        s.liquids = [](int, int) { return std::make_pair(stable, unstable); };
        const auto out = pol.run(s.problem("seed"), cpp::StageSet(N, 0), start0);
        check(out.end == cpp::End::liquidUnstable && has(out.message, "liquid II of stage 3 is itself unstable")
              && has(out.message, "not built") && s.nSolves == 2,
              "I: a liquid of a split stage unstable -> refused by name, no re-initialisation");
        std::printf("%s\n", out.message.c_str());
    }
    {
        Script s; cpp::Policy pol;
        s.overall = [](int, const cpp::StageSet& set)
        { auto v = verdicts({N - 2}, unstable); if (cpp::empty(set)) v[3] = unstable; return v; };
        const auto out = pol.run(s.problem("seed"), cpp::StageSet(N, 0), start0);
        check(out.end == cpp::End::structuralSplit && out.set == setOf({3}) && s.nSolves == 2 && s.nInit == 1,
              "I: stage 6 is never entered; refused only at the converged round that would be accepted");
        std::printf("%s\n", out.message.c_str());
    }
    {
        Script s; cpp::Policy pol;
        s.overall = [](int, const cpp::StageSet&) { return verdicts({2, 3}, unstable); };
        s.pair    = [](int) { cpp::Candidate c; c.reason = "no candidate polished"; return c; };
        const auto out = pol.run(s.problem("seed"), cpp::StageSet(N, 0), start0);
        check(out.end == cpp::End::notInitialised && has(out.message, "stage 2 (unstable") && has(out.message, "stage 3 (unstable"),
              "I: none of the round's stages could be initialised -> failed by name");
        std::printf("%s\n", out.message.c_str());
    }
    {
        Script s; cpp::Policy pol;
        s.overall = [](int k, const cpp::StageSet&) { return k == 1 ? verdicts({2, 3}, unstable) : verdicts({}, stable); };
        s.pair    = [](int j) { cpp::Candidate c; c.ok = (j == 2); c.xI = {0.9, 0.1}; c.xII = {0.1, 0.9}; c.beta = 0.2; return c; };
        const auto out = pol.run(s.problem("seed"), cpp::StageSet(N, 0), start0);
        check(out.end == cpp::End::accepted && out.set == setOf({2})
              && pol.rounds()[0].notInitialised == std::vector<int>{3},
              "I: a stage no candidate polishes does not enter THIS round (announced); the other does");
    }
    //  (J) pseudo-transient at most once per problem
    {
        Script s; cpp::Policy pol;
        s.usedPT  = [](int k) { return k == 1; };
        s.overall = [](int k, const cpp::StageSet&) { return k <= 2 ? verdicts({k + 1}, unstable) : verdicts({}, stable); };
        pol.run(s.problem("seed"), cpp::StageSet(N, 0), start0);
        const bool once = s.ptAllowed.size() == 3 && s.ptAllowed[0] && !s.ptAllowed[1] && !s.ptAllowed[2];
        Script f;
        pol.run(f.problem("fullMESH"), cpp::StageSet(N, 0), start0);
        check(once && f.ptAllowed[0], "J: pseudo-transient allowed until a solve used it, once per problem");
    }

    std::printf("constants: setChangeBudget %d, pinThreshold %.1e, confirmGap %.1e, repeatTol %.1e\n",
                cpp::setChangeBudget, static_cast<double>(cpp::pinThreshold),
                static_cast<double>(cpp::confirmGap), static_cast<double>(cpp::repeatTol));
    std::printf("%s\n", fails ? "column_phase_policy_check: FAILED" : "column_phase_policy_check: all passed");
    return fails ? 1 : 0;
}
