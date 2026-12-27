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

Description
    ColumnWork (C566 S1): what a column's Newton solves COST, counted, and the
    FREEZE dump that proves a refactor moved no number.

    The counters: residual evaluations, Jacobian residual evaluations by kind,
    Newton iterations and solves by RUNG (the tag of the call site), the rung
    that produced the answer, K-value and enthalpy evaluations (process-wide
    atomics read as a delta over the column's solve), wall time by phase.
    Pure bookkeeping: nothing here feeds back into a number.

    CHOUPO_COLUMN_FREEZE=<dir>: one file per Newton solve,
    <dir>/<unit>/solve<ordinal>_<rung>.txt, with x and F as hexadecimal
    doubles at every iterate the solver reports, then the final vector, the
    iteration count and the stop reason.  The hook CHAINS the caller's onIter
    (recordResidual) and never replaces it.  PseudoTransient clears its inner
    onIter (PseudoTransient.cpp:80) and is NOT edited: a march is frozen by
    its END vector and by the Newton that follows it.  Compare two trees with
    bin/curate/column_freeze_compare.py.
\*---------------------------------------------------------------------------*/

#ifndef CHOUPO_COLUMN_WORK_H
#define CHOUPO_COLUMN_WORK_H

#include <atomic>
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <functional>
#include <map>
#include <mutex>
#include <sstream>
#include <string>

#include "core/PropertySourceLog.H"
#include "solver/NewtonND.H"

namespace Choupo
{
namespace columnwork
{

//- Process-wide evaluation counters (relaxed atomics; the residual runs its
//  finite-difference columns in parallel).  Read as a delta over one solve.
struct EvalCounters
{
    std::atomic<long> K{0};
    std::atomic<long> H{0};
};
inline EvalCounters& evals() { static EvalCounters c; return c; }
inline void countK() { evals().K.fetch_add(1, std::memory_order_relaxed); }
inline void countH() { evals().H.fetch_add(1, std::memory_order_relaxed); }

class ColumnWork
{
public:
    struct Rung
    {
        long solves = 0, iterations = 0, residualEvals = 0, jacobianEvals = 0;
        long converged = 0;
    };

    ColumnWork()
      : k0_(evals().K.load()), h0_(evals().H.load()),
        t0_(std::chrono::steady_clock::now()) {}

    std::map<std::string, Rung>   rungs;          // by call-site tag
    std::map<std::string, long>   jacobianByKind; // residual evals spent in Jacobians
    std::map<std::string, double> phaseSeconds;   // wall time by phase
    std::string                   answerRung;     // the last converged rung

    //- Time a phase (RAII).
    class Phase
    {
    public:
        Phase(ColumnWork& w, std::string n)
          : w_(w), n_(std::move(n)), t_(std::chrono::steady_clock::now()) {}
        ~Phase()
        {
            w_.phaseSeconds[n_] += std::chrono::duration<double>(
                std::chrono::steady_clock::now() - t_).count();
        }
    private:
        ColumnWork& w_; std::string n_;
        std::chrono::steady_clock::time_point t_;
    };

    long totalResidualEvals() const
    { long s = 0; for (auto& p : rungs) s += p.second.residualEvals; return s; }

    std::string line() const
    {
        std::ostringstream o;
        o << "  [work] column solve: " << totalResidualEvals()
          << " residual evaluations; Jacobian evaluations by kind {";
        bool f = true;
        for (auto& p : jacobianByKind)
        { o << (f ? "" : ", ") << p.first << " " << p.second; f = false; }
        o << "}; Newton iterations by rung {";
        f = true;
        for (auto& p : rungs)
        {
            o << (f ? "" : ", ") << p.first << " " << p.second.iterations << " in "
              << p.second.solves << " solve(s)";
            f = false;
        }
        o << "}; answer from rung " << (answerRung.empty() ? "none" : answerRung)
          << "; " << (evals().K.load() - k0_) << " K and "
          << (evals().H.load() - h0_) << " enthalpy evaluations (process-wide"
             " counters, parallel columns of one pass share them); wall "
          << std::chrono::duration<double>(std::chrono::steady_clock::now() - t0_).count()
          << " s";
        for (auto& p : phaseSeconds) o << ", " << p.first << " " << p.second << " s";
        o << "\n";
        return o.str();
    }

private:
    long k0_, h0_;
    std::chrono::steady_clock::time_point t0_;
};

inline void appendHex(std::string& s, const char* tag, int it, const sVector& v)
{
    char b[48];
    s += tag; s += ' '; s += std::to_string(it);
    for (auto d : v) { std::snprintf(b, sizeof b, " %a", static_cast<double>(d)); s += b; }
    s += '\n';
}

//- The freeze file of this solve (nullptr-equivalent: empty path when off).
inline std::string freezePath(const std::string& rung)
{
    const char* dir = std::getenv("CHOUPO_COLUMN_FREEZE");
    if (!dir || !*dir) return {};
    static std::mutex m;
    static std::map<std::string, int> ordinal;
    std::string type, unit;
    PropertySourceLog::instance().current(type, unit);
    if (unit.empty()) unit = "unit";
    int n;
    { std::lock_guard<std::mutex> g(m); n = ++ordinal[unit]; }
    char nb[16]; std::snprintf(nb, sizeof nb, "%05d", n);
    const std::filesystem::path d = std::filesystem::path(dir) / unit;
    std::error_code ec;
    std::filesystem::create_directories(d, ec);
    return (d / (std::string("solve") + nb + "_" + rung + ".txt")).string();
}

//- solver::newtonND with the books kept: counts, the rung, the freeze dump.
//  The residual is wrapped ONLY to count; the vector it returns is untouched.
inline solver::NDResult columnNewton(ColumnWork& w, const char* rungTag,
        const std::function<sVector(const sVector&)>& F, const sVector& x0,
        solver::NDOptions opts)
{
    const std::string rung(rungTag);
    std::atomic<long> nRes{0};
    const std::function<sVector(const sVector&)> counted =
        [&](const sVector& u) -> sVector
        { nRes.fetch_add(1, std::memory_order_relaxed); return F(u); };

    const std::string path = freezePath(rung);
    std::string dump;
    if (!path.empty())
    {
        const auto prev = opts.onIter;           // CHAIN, never replace
        opts.onIter = [&dump, prev](const solver::NDTrace& tr)
        {
            if (prev) prev(tr);
            appendHex(dump, "x", tr.iteration, tr.x);
            appendHex(dump, "F", tr.iteration, tr.F);
        };
    }
    //  An assembled Jacobian (`jacobian` set) costs no residual pass: what is
    //  counted under it is its one dense finite-difference audit (C1068: that
    //  audit was filed as "FD-coloured").
    const char* kind = opts.denseJacobian ? "analytic-dense"
                     : opts.closedFormJacobian ? "closed-form-term+FD"
                     : opts.blockTri.nBlocks == 0 ? "FD-dense"
                     : opts.blockTri.jacobian ? "FD audit of the assembled Jacobian" : "FD-coloured";
    const solver::NDResult r = solver::newtonND(counted, x0, opts);

    ColumnWork::Rung& g = w.rungs[rung];
    ++g.solves; g.iterations += r.iterations; g.residualEvals += nRes.load();
    g.jacobianEvals += r.jacobianEvals; if (r.converged) ++g.converged;
    w.jacobianByKind[kind] += r.jacobianEvals;
    if (r.converged) w.answerRung = rung;

    if (!path.empty())
    {
        appendHex(dump, "xfinal", r.iterations, r.x);
        char b[96];
        std::snprintf(b, sizeof b, "iterations %d\nconverged %d\nresidual %a\n",
                      r.iterations, r.converged ? 1 : 0, static_cast<double>(r.residual));
        dump += b;
        dump += "stopReason " + r.stopReason + "\n";
        std::ofstream(path) << dump;
    }
    return r;
}

} // namespace columnwork
} // namespace Choupo

#endif
