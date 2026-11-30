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
    Choupo::solver

Description
    PSEUDO-TRANSIENT CONTINUATION (C538 P1): a globaliser for F(w) = 0 that
    marches the implicit pseudo-time system

        G(w; w_old, dt) = F(w) + (1/dt) D (w - w_old) = 0

    one step at a time, each step solved by a few inner Newton iterations
    (`newtonND`), with the step growing as the steady residual falls
    (switched evolution relaxation, SER):

        dt_{m+1} = dt_m * clamp( (|F_{m-1}| / |F_m|)^serExponent,
                                 shrinkMin, growthMax ).

    D is a non-negative diagonal: `timeWeight[k] > 0` marks row k as a
    DYNAMIC row (an accumulation term), 0 marks an ALGEBRAIC row (the
    column's bubble-point row, which has no time term).  The sign is the
    one that damps: F is `out - in - generation`, the accumulation is
    `H dx/dt = -F`, so the implicit step is F + (H/dt)(x - x_old) = 0.

    Fixed points of G are exactly those of F for every dt: the method
    changes the PATH, never the answer.  The kernel stops at the HAND-OFF
    (|F| <= handOffTol) and returns; the caller finishes with its own
    Newton (the steady solve of today), so the converged answer is the
    caller's Newton answer.  Nothing of any unit lives here.

    A step is REJECTED (dt halved, same w) when the inner solve throws, is
    not finite, or its own residual |G| is not below acceptRatio times the
    steady |F| at the step's start (unless the inner Newton converged).  Every
    count is returned for the caller to print: a convergence aid is never
    silent.

    The method does not select between stable states and does not promise
    to avoid unstable ones once dt is large (then it IS Newton).
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"
#include "solver/NewtonND.H"

#include <functional>
#include <string>
#include <vector>

namespace Choupo::solver {

struct PTOptions
{
    scalar dt0         = 1.0;     // first pseudo-time step (in units of the rows' own time scale)
    scalar dtMax       = 1.0e6;   // ceiling of dt
    scalar growthMax   = 4.0;     // largest SER growth factor per accepted step
    scalar shrinkMin   = 0.5;     // smallest SER factor per accepted step
    scalar serExponent = 1.0;
    scalar acceptRatio = 0.9;     // accepted: |G| below this fraction of |F_old| (or inner converged)
    scalar handOffTol  = 0.1;     // stop and return when |F|_2 <= this
    int    maxSteps    = 500;     // accepted steps
    int    nInner      = 3;       // inner Newton iterations per step
    int    maxRejected = 60;      // rejected steps before giving up
};

struct PTResult
{
    sVector     x;                    // last accepted iterate
    scalar      residual   = 0.0;     // |F|_2 at x
    scalar      residual0  = 0.0;     // |F|_2 at the start (after initialise)
    int         steps      = 0;       // accepted
    int         rejected   = 0;
    int         innerIterations = 0;
    scalar      dtLast     = 0.0;
    bool        handedOff  = false;   // |F| <= handOffTol reached
    std::string stopReason;           // empty when handedOff
};

//  `initialise`, when set, maps the start to a state whose ALGEBRAIC rows are
//  consistent (the column: each stage's T at the bubble point of its seed x);
//  it is accepted only if it is finite and lowers |F|.
//  `inner` is the caller's NDOptions (box, structure, globalisation); the
//  kernel overrides maxIter, tolerance and onIter on its own copy.
PTResult pseudoTransient(
    const std::function<sVector(const sVector&)>& F,
    const sVector&               w0,
    const std::vector<scalar>&   timeWeight,
    const NDOptions&             inner,
    const PTOptions&             pt,
    const std::function<sVector(const sVector&)>& initialise = nullptr);

} // namespace Choupo::solver
