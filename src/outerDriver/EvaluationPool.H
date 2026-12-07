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
    EvaluationPool.H

Description
    Evaluates a list of points of an expensive black box in FORKED CHILD
    PROCESSES and returns the records in the ORDER OF THE LIST, whatever
    finished first (docs/design/c587-parallel-mads-and-analytic-units.md,
    A.3).  A process, not a thread: the engine keeps mutable state in
    objects the evaluator shares, so each evaluation gets its own copy of
    the address space; the pipe is the child's only channel.

    "The model failed here" is not "the evaluation was not carried out".
    A child that ends by exit 0 with a complete record returns that record;
    one that crashes (SIGSEGV, SIGFPE, SIGABRT, SIGBUS, SIGILL) is Crashed;
    one that exhausts its declared CPU limit (SIGXCPU) is TimedOut -- both
    properties of the POINT.  A child the MACHINE removed (SIGKILL, SIGTERM,
    SIGINT, SIGHUP, a short record, a failed fork) is re-run once, alone; if
    it ends the same way again the run throws PoolResourceFailure naming the
    point and the cause.  Such a point never becomes a record.

    Nothing in this file prints to stdout.  Notices that are not a function
    of the case (back end, memory) go to stderr.

    Serial back end (__EMSCRIPTEN__, _WIN32, or CHOUPO_EVALUATION_POOL=
    serial): the body runs in this process, one point after another, same
    order, same records.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"

#include <cstddef>
#include <functional>
#include <stdexcept>
#include <string>
#include <vector>

namespace Choupo
{

//- What the pool says about how a child ended, beside the caller's own
//  failKind.  Completed: the body returned (ok or failed by the model).
enum class PoolOutcome { Completed = 0, Crashed = 1, TimedOut = 2 };

//- What crosses the pipe.
struct EvalRecord
{
    bool        ok = false;
    scalar      f  = 0.0;
    sVector     c;                          // constraint residuals
    int         failKind = 0;               // the caller's own enumeration
    std::string cause;                      // empty when ok
    std::string closureKey;                 // the closure guard's key, when it fired
    bool        closureUnpublished = false; // the run publishes no closure
    std::string text;                       // what the body would have printed (C587 S-A5: an
                                            //   integer value's inner run, replayed in list order)
    int         jacobianThreads = 0;        // set by the pool in the child: the thread count its
                                            //   Jacobian rule gives AFTER the body (cap evidence)
    PoolOutcome outcome = PoolOutcome::Completed;   // set by the pool, not sent
};

//- An evaluation that could not be CARRIED OUT twice (the machine, not the
//  model).  what() names the point, the signal or errno and the memory.
class PoolResourceFailure : public std::runtime_error
{
public:
    explicit PoolResourceFailure(const std::string& what) : std::runtime_error(what) {}
};

class EvaluationPool
{
public:
    struct Options
    {
        std::size_t threads         = 1;    // children alive at once
        std::size_t childThreadCap  = 1;    // solver::setThreadCap in each child
        scalar      cpuLimitSeconds = 0.0;  // 0 = none (RLIMIT_CPU in the child)
        std::string who;                    // for notices
    };

    explicit EvaluationPool(Options opts);

    //- body(xs[k]) for every k; the result is in the ORDER OF xs.  Throws
    //  PoolResourceFailure when an evaluation could not be carried out twice.
    std::vector<EvalRecord> run(const std::vector<sVector>& xs,
                                const std::function<EvalRecord(const sVector&)>& body);

    //- "4 processes (fork)" | "serial: <why>"
    std::string describe() const;

    //- Three trivial children; throws std::runtime_error on a miss.
    static void selfCheck();

    //- True when this process runs bodies in forked children.
    bool forks() const { return forks_; }

    //- What the HOST binary is, set once by its main(): the pool is for
    //  choupoSolve only (A.3), and `solutionControl { write true; }` refuses
    //  it.  A binary that never calls setHost is refused by name.
    static void setHost(const std::string& binary, bool writesInstants);
    static const std::string& hostBinary();
    static bool hostWritesInstants();

    //- Simulator passes that ran in forked children: the parent's own pass
    //  counter never sees them (the end-of-run caveat quotes the count).
    static void noteRemotePasses(std::size_t n);
    static std::size_t remotePasses();

private:
    Options opts_;
    bool    forks_ = false;
    std::string why_;
};

} // namespace Choupo
