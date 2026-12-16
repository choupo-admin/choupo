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
Namespace
Namespace
    Choupo::columnLadder

Description
    See ColumnLadder.H.
\*---------------------------------------------------------------------------*/

#include "unitOperations/distillation/ColumnLadder.H"

#include "unitOperations/distillation/ColumnInternal.H"

#include "thermo/SaturationCurves.H"

#include <algorithm>
#include <cstddef>
#include <exception>
#include <functional>
#include <iostream>
#include <sstream>
#include <string>
#include <utility>
#include <vector>

namespace Choupo::columnLadder {

solver::NDOptions baseNewtonOptions(int maxIter)
{
    solver::NDOptions o;
    o.tolerance = 1.0e-9;
    o.maxIter   = maxIter;
    o.parallel  = true;
    return o;
}

SaturationRange feedSaturationRange(const ThermoPackage& thermo, scalar Ptop, scalar Pbottom, std::size_t N,
                                    std::size_t n, const std::vector<scalar>& Ffeed,
                                    const std::vector<sVector>& zfeed)
{
    SaturationRange r;
    for (std::size_t i = 0; i < n; ++i)
    {
        bool fed = false;
        for (std::size_t j = 0; j < N && !fed; ++j)
            fed = Ffeed[j] > 0.0 && zfeed[j][i] > 0.0;
        if (!fed) continue;
        //  C765: the lower bound at the top's pressure, the upper at the sump's (one call when
        //  they are the same number).
        const scalar ts = pureSaturationTemperature(thermo, i, Ptop);
        if (!(ts > 0.0)) continue;
        const scalar tsB = (Pbottom == Ptop) ? ts : pureSaturationTemperature(thermo, i, Pbottom);
        r.tsMin = (r.tsMin > 0.0) ? std::min(r.tsMin, ts) : ts;
        r.tsMax = std::max(r.tsMax, (tsB > 0.0) ? tsB : ts);
    }
    return r;
}

solver::NDResult kaContinuation(const std::function<void(scalar)>& setS,
                                const std::function<solver::NDResult(const sVector&)>& solveFrom,
                                const sVector& uStart, int verbosity,
                                const std::string& announceHead,
                                const std::function<void(const sVector&)>& onFirstAccepted)
{
    sVector uDone = uStart;
    scalar sDone = 0.0, ds = 1.0;
    int    iters = 0;
    std::vector<scalar> accepted;
    solver::NDResult res;
    while (sDone < 1.0 && ds >= 1.0 / 64.0)
    {
        const scalar sTry = std::min(1.0, sDone + ds);
        setS(sTry);
        auto r = solveFrom(uDone);
        iters += r.iterations;
        if (r.converged)
        {
            uDone = r.x;
            sDone = sTry;
            accepted.push_back(sDone);
            if (accepted.size() == 1 && onFirstAccepted) onFirstAccepted(uDone);
            ds = std::min(2.0 * ds, 1.0 - sDone);
        }
        else
            ds *= 0.5;
        res = r;
    }
    setS(1.0);
    res.converged  = res.converged && sDone >= 1.0;
    res.iterations = iters;
    if (verbosity >= 2 && !announceHead.empty())
    {
        std::ostringstream m;                      // leave std::cout's format as found
        m << announceHead << " in " << accepted.size() << " continuation step(s) (s =";
        for (scalar a : accepted) m << " " << a;
        m << "; " << iters << " Newton iterations)"
          << (sDone >= 1.0 ? "" : " -- NOT reached: the step fell below 1/64")
          << "\n";
        std::cout << m.str();
    }
    return res;
}

solver::NDResult catalystContinuation(const std::function<void(scalar)>& setScale,
                                      const std::function<solver::NDResult(const sVector&)>& solveFrom,
                                      const sVector& uStart, int verbosity,
                                      const std::string& stepLabel, const std::string& announceHead)
{
    sVector wK = uStart;
    scalar sDone = 0.0, sTry = 0.01;
    int itersTot = 0;
    std::vector<scalar> acc;
    const scalar sMin = 1.0e-4;
    solver::NDResult res;
    while (sDone < 1.0 && (sTry - sDone) >= sMin)
    {
        setScale(sTry);
        auto r = solveFrom(wK);
        itersTot += r.iterations;
        res = r;
        if (verbosity >= 3)
            std::cout << "  [solver] " << stepLabel << ": catalyst fraction s = "
                      << sTry << (r.converged ? " converged in " : " NOT converged after ")
                      << r.iterations << " iterations (|F| = " << r.residual << ")\n";
        if (r.converged)
        {
            wK = r.x; sDone = sTry; acc.push_back(sDone);
            sTry = std::min(1.0, sDone * 3.0);
        }
        else sTry = sDone + 0.5 * (sTry - sDone);
    }
    setScale(1.0);
    res.converged = res.converged && sDone >= 1.0;
    res.iterations = itersTot;
    if (verbosity >= 2 && !announceHead.empty())
    {
        std::ostringstream m;
        m << announceHead << " in " << acc.size() << " continuation step(s) (s =";
        for (scalar a : acc) m << " " << a;
        m << "; " << itersTot << " Newton iterations)"
          << (sDone >= 1.0 ? "" : " -- NOT reached: the step fell below 1e-4")
          << "\n";
        std::cout << m.str();
    }
    return res;
}

//  THE RUNG "reaction-off seed" (C566 S10; scope and contract in ColumnLadder.H).
//  Measured 2026-12-07, phase 1 on the bounded Newton instead (an uncommitted probe):
//  column05 stops NOT converged at |F| = 1.07 after 70 iterations (legacy: 8, 3.2e-11);
//  column19 and column20 converge in 17 and 16 iterations (legacy: 7 and 7).  The later
//  phases reach the same column (1.1e-10 relative on column05, 1e-11 on the others).
const char* const kReactionOffSeedRung = "reaction-off seed";

bool reactionOffSeedApplies(bool hasReactionBlock, bool newtonBounded)
{
    return hasReactionBlock && newtonBounded;
}

solver::NDResult reactionOffSeed(solver::NDOptions& opts, const solver::NDOptions& boxedOpts,
                                 bool& refuseFractions,
                                 const std::function<solver::NDResult()>& phase1, int verbosity)
{
    opts.lower.clear();
    opts.upper.clear();
    opts.typX.clear();
    opts.globalisation = solver::Globalisation::legacy;
    refuseFractions = false;
    if (verbosity >= 1)
        std::cout << "  [solver] rung `" << kReactionOffSeedRung << "`: this column carries a"
                     " `reaction` block, so its constant-molal phase 1 (reaction off, the"
                     " products nobody feeds at x = 0) runs the legacy Newton (monotone line"
                     " search, no bounds, no fraction refusals); it only seeds -- phase 2 and"
                     " the full MESH run the bounded Armijo contract\n";
    solver::NDResult res = phase1();
    opts = boxedOpts;
    refuseFractions = true;
    return res;
}

std::string thermodynamicRetry(const ThermoRetry& r)
{
    using columnInternal::sciStr;
    std::string note;
    r.freezeFirstAttempt();
    sVector Tr;  std::vector<sVector> xr;  std::string whyNot;
    if (!r.thermodynamicSeed(Tr, xr, whyNot))
    {
        note = "the thermodynamic profile could not be built (" + whyNot + ")";
        r.announce(r.rung, r.failedRun, "the profile could not be built: " + whyNot, false);
        return note;
    }
    r.prepare(Tr, xr);
    try
    {
        const solver::NDResult r2 = r.run(Tr, xr);
        if (r2.converged)
        {
            r.announce(r.rung, r.failedRun, "CONVERGED in " + std::to_string(r2.iterations)
                + " Newton iterations (" + r.firstStopped + " stopped at |F| = "
                + sciStr(r.firstResidual) + ")", true);
            r.onRescued(r2);
        }
        else
        {
            note = "the retry from the thermodynamic profile stopped at |F| = "
                + sciStr(r2.residual) + " after " + std::to_string(r2.iterations)
                + " iterations";
            r.announce(r.rung, r.failedRun, "it did NOT converge either (|F| = "
                + sciStr(r2.residual) + " against the first attempt's "
                + sciStr(r.firstResidual) + "); the FIRST attempt's iterate is kept"
                  " whichever ended lower, because the diagnosis is about it", false);
            r.keepFirst();
        }
    }
    catch (const std::exception& e)
    {
        //  Optional by construction: a refusal during the retry (a hard one
        //  included) must not turn a diagnosed NOT-converged column into a
        //  refusal exit -- it is announced and the first result stands.
        const std::string m = e.what();
        note = "the retry from the thermodynamic profile was refused: " + m.substr(0, m.find('\n'));
        r.announce(r.rung, r.failedRun, "the profile could not be priced (" + m.substr(0, m.find('\n'))
            + "); the first attempt's iterate is kept", false);
        r.keepFirst();
    }
    return note;
}

void pseudoTransientRungs(const PseudoTransientRungs& p)
{
    using columnInternal::sciStr;
    p.freezeFirstAttempt();
    try
    {
        const solver::NDResult r3 = p.march("simultaneous, retry rung 2");
        if (r3.converged)
            p.onRescued(r3);
        else
        {
            p.restoreFirst();
            //  RETRY RUNG 3 (C538 Young): THE MARCH CARRIED TO A TIGHT HAND-OFF.  Rung 2 hands
            //  the column to the steady Newton as soon as |F| falls under the default hand-off;
            //  a column whose composition front must still travel many stages (a heteroazeotropic
            //  dehydration: the entrainer's front is sharp and its inventory settles slowly) is
            //  then inside that tolerance and far from the answer, and the Newton stalls on the
            //  front.  The same march is therefore repeated to a hand-off ten thousand times
            //  tighter with a longer step budget -- same equations, same finisher, announced --
            //  and only after rung 2 has failed, so no converging column is touched.
            const std::pair<scalar, int> tight = p.tighten();
            std::cerr << "  [solver] column '" << p.unitName << "' (retry rung 3): the pseudo-transient"
                         " march is repeated to a tight hand-off (|F| <= " << sciStr(tight.first)
                      << ", at most " << tight.second << " steps) because the steady Newton stalled"
                         " from the default hand-off\n";
            try
            {
                const solver::NDResult r4 = p.march("simultaneous, retry rung 3 (tight hand-off)");
                p.untighten();
                if (r4.converged)
                    p.onRescued(r4);
                else p.restoreFirst();
            }
            catch (...) { p.untighten();  throw; }
        }
    }
    catch (const std::exception& e)
    {
        const std::string m = e.what();
        std::cerr << "  [solver] column '" << p.unitName << "' (retry rung 2): the"
                     " pseudo-transient march was refused ("
                  << m.substr(0, m.find('\n')) << "); the first attempt's iterate is kept\n";
        p.restoreFirst();
    }
}

} // namespace Choupo::columnLadder
