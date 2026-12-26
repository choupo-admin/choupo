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
Function
    Choupo::solver::advanceToEvent

Description
    THE ONE EVENT LOCATION of the adaptive drivers: WHEN, inside an interval
    the integrator crossed, did a condition on the state start to hold?

    A condition is known here only by its MARGIN g(state): positive when it
    holds, zero or negative when it does not.  `advanceToEvent` integrates the
    units over [t0, t1] and reads g at every ACCEPTED step.  At the first step
    whose end has g > 0 it stops the sweep and closes in on the crossing:

        a = the step's start (does not hold),   b = its end (holds)
        while b - a > tolerance:
            integrate from a to a trial time c, with the same integrator
            holds at c ?  b = c  :  a = c

    c is the secant root of g, pushed half a tolerance towards the farther end
    of the bracket, and the midpoint whenever two trials failed to halve it.
    The units are left at b, so the condition DOES hold at the time returned,
    and the true crossing is at most `tolerance` earlier.  Every state the run
    keeps comes out of the integrator, never out of an interpolation; the
    states tried and dropped are overwritten in the units.

    What it cannot see: a condition that starts and stops holding inside ONE
    accepted step.  `deltaTmax` is the guard for that.
\*---------------------------------------------------------------------------*/

#pragma once

#include "AdaptiveTimeStep.H"

#include <algorithm>
#include <cmath>
#include <functional>
#include <limits>
#include <stdexcept>
#include <vector>

namespace Choupo::solver
{

struct EventOutcome
{
    bool   found   = false;
    scalar t       = 0.0;     // the time the units stand at
    scalar width   = 0.0;     // s, the bracket left around the crossing
    int    trials  = 0;       // integrations made to close it
};

inline EventOutcome advanceToEvent(AdaptiveTimeStepper&               stepper,
                                   const std::vector<OdeUnit>&        units,
                                   scalar t0, scalar t1, scalar tolerance,
                                   const std::function<scalar()>&     margin,
                                   const AdaptiveTimeStepper::StepCallback& onStep = {})
{
    if (!(tolerance > 0.0))
        throw std::runtime_error("advanceToEvent: the time tolerance must be above zero");

    //  Thrown by the accepted-step hook to leave the sweep at the step that
    //  crossed.  Not a std::exception: nothing between here and there may take
    //  it for a failure of the model.
    struct Crossed { scalar tEnd; };

    const auto pack = [&]
    {
        std::vector<sVector> y;
        for (const auto& u : units) y.push_back(u.pack());
        return y;
    };
    const auto commit = [&](const std::vector<sVector>& y)
    { for (std::size_t u = 0; u < units.size(); ++u) units[u].commit(y[u]); };

    //  the last accepted state at which nothing held, and the first at which
    //  something did
    scalar a = t0, ga = margin();
    std::vector<sVector> ya = pack();
    scalar b = t1, gb = 0.0;
    std::vector<sVector> yb;

    EventOutcome out;
    out.t = t1;
    try
    {
        stepper.advance(units, t0, t1, onStep, [&](scalar tEnd, scalar)
        {
            const scalar g = margin();
            if (g > 0.0) { gb = g; yb = pack(); throw Crossed{ tEnd }; }
            a = tEnd; ga = g; ya = pack();
        });
        return out;
    }
    catch (const Crossed& c) { b = c.tEnd; }

    //  No bracket can be closed below the spacing of the clock's own numbers.
    const scalar tol = std::max(tolerance,
        8.0 * std::numeric_limits<scalar>::epsilon() * std::max(std::abs(b), std::abs(a)));
    scalar before = 4.0 * (b - a);           // the width two trials ago
    scalar last   = 2.0 * (b - a);
    while (b - a > tol)
    {
        const scalar w = b - a;
        scalar c = 0.5 * (a + b);
        if (std::isfinite(ga) && ga <= 0.0 && w <= 0.5 * before)
        {
            const scalar root = a + w * (-ga) / (gb - ga);
            c = root + (root - a < b - root ? 0.5 : -0.5) * tol;
            c = std::min(std::max(c, a + 0.25 * tol), b - 0.25 * tol);
        }
        before = last;
        last   = w;

        commit(ya);
        stepper.advance(units, a, c);
        ++out.trials;
        const scalar g = margin();
        if (g > 0.0) { b = c; gb = g; yb = pack(); }
        else         { a = c; ga = g; ya = pack(); }
    }
    commit(yb);
    out.found = true;
    out.t     = b;
    out.width = b - a;
    return out;
}

} // namespace Choupo::solver
