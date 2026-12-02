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
    Michelsen tangent-plane-distance (TPD) stability test, simplified
    for the educational target.  Reference: Michelsen (1982),
    "The Isothermal Flash Problem. Part I. Stability".

    Given a feed composition z at (T, P) and the activity-coefficient
    model of one phase, the test asks:

        "Is there another composition y at which the chemical potential
         of every component lies strictly below the tangent plane drawn
         at z ?"

    If yes (TPD < 0), the feed is unstable and a phase split exists.
    The converged y is then a sound initial guess for the dominant
    incipient phase in a 2-phase Rachford-Rice solve.

    Numerical procedure (successive substitution on Y, where y = Y/ΣY):

        h_i      = ln(z_i  · γ_i(z) )
        Y_i^{0}  = small bias toward a single pure component (one trial
                   per pure component is sufficient for binary; more for
                   higher dimensions)

        Y_i^{m+1}    = exp(h_i - ln γ_i(y^{m}) )
        y^{m+1}      = Y^{m+1} / Σ Y^{m+1}
        tm(Y)        = 1 + Σ Y_i (ln Y_i + ln γ_i(y) - h_i - 1)

        converged → check  ΣY > 1  (or tm < 0  for stability decision)

    The ln γ_i(y) term is the test: without it tm is -g^E(y)/RT at the
    trivial point Y = z, and every liquid with a positive excess Gibbs
    energy reads "unstable" (DEV.md 4c C123, finding 5 -- this formula
    was written here, and computed, without it).  The trajectory minimum
    of the TRUE tm is kept over every iterate visited: a Y with tm < 0 is
    a proof of instability whether or not the iteration then drifts back
    to the trivial point.

    For multi-component, runs one probe per pure-component starting
    point and keeps the most stable (lowest tm) one.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"
#include "thermo/phase/Phase.H"

namespace Choupo::solver {

struct StabilityResult
{
    bool      unstable   = false;     // true if a phase split was detected
    scalar    tmMin      = 0.0;       // smallest tm found across all probes
    sVector   trialY;                 // converged composition of incipient phase
    int       iterations = 0;
    int       probeIndex = -1;        // which pure-component probe gave tmMin
    //  MARGINAL (C553 a): the test did not cross tmTol, yet a trial phase
    //  DISTINCT from the feed has tm below the arithmetic floor.  tm is
    //  exactly 0 at Y = z and a negative value at any other Y is a proof of
    //  instability, so this is a real, weak instability (the neighbourhood
    //  of a plait or consolute point, where tm goes to zero quadratically
    //  with the distance between the layers).  `unstable` stays false: the
    //  caller must either CONFIRM the split by solving it or ANNOUNCE the
    //  verdict as marginal; it is never published silently as one liquid.
    bool      marginal   = false;
};

//  The marginal band's inner edge.  tm is dimensionless (a Gibbs energy per
//  mole of trial phase over RT), so the floor is already relative to the
//  problem's scale: 1e-8 is four orders above the roundoff of evalTm (1e-12)
//  and of any activity model's own iteration, and a trial closer to the feed
//  than 1e-3 in every mole fraction is the trivial point, not a phase.
constexpr scalar tmMarginalFloor    = 1.0e-8;
constexpr scalar tmMarginalDistinct = 1.0e-3;

//  EXTRA TRIAL STARTS (C538 slice A).  The default is the flash's own set
//  (one start per pure component plus one perturbed feed), unchanged byte for
//  byte.  A caller that must not miss a gap far from every vertex (the
//  column's stage liquids) asks for the binary midpoints (x_i = x_j = 0.5,
//  every pair) and may pass compositions of its own (neighbouring stages).
//  They are starts, not a proof: a test that finds no tm < 0 does not prove
//  stability.
struct StabilityStarts
{
    bool                 binaryMidpoints = false;
    std::vector<sVector> compositions;
};

// Run the Michelsen stability test.
//   phase  — the liquid phase whose γ(T,x) is queried
//   T      — temperature [K]
//   P      — pressure [bar]  (unused for liquid γ models but kept uniform)
//   z      — feed composition (Σz = 1)
//   tmTol  — threshold for declaring instability (typical: -1e-3 to 0);
//            between tmTol and -tmMarginalFloor the result is `marginal`
StabilityResult michelsenTPD(const Phase&    phase,
    scalar          T,
    scalar          P,
    const sVector&  z,
    scalar          tmTol     = -1.0e-3,
    int             maxIter   = 100,
    scalar          ssTol     = 1.0e-6,
    const StabilityStarts& extra = StabilityStarts{});

} // namespace Choupo::solver
