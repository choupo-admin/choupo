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
-------------------------------------------------------------------------------
Class
    Choupo::packed::linearReactiveFilm

Description
    The LINEAR REACTIVE LIQUID FILM, in closed form (Danckwerts film theory).
    One solute A diffuses through a liquid film of thickness delta = D/kL and
    reacts there by a pseudo-first-order law, r = k' C.  With a gas film in
    series (kG, mc = C_G^I / C_I) the interface state is solved in closed form.

        Ha = sqrt(k' D) / kL            (the film Hatta number)
        a  = Ha coth Ha                 b = Ha / sinh Ha
        J0     = kL (a CI - b Cb)       flux into the film at the interface
        Jdelta = kL (b CI - a Cb)       flux out of the film into the bulk
        consumed = J0 - Jdelta = kL (a - b)(CI + Cb),   a - b = Ha tanh(Ha/2)
        CI = (kG CGb + kL b Cb) / (kG mc + kL a)

    + is interface -> bulk.  Ha -> 0 gives a = b = 1 and both fluxes
    kL (CI - Cb).  Cb = 0 gives the enhancement E = a = Ha / tanh Ha.

    PURE MATHS: no thermodynamics, no records.  Concentrations are in ONE
    consistent unit chosen by the caller (the bench uses mol/m3).  This is the
    function the packed absorber's reactive film and the props bench share;
    the bench (propertyOps/ReactiveFilmBench) only reads a dictionary and
    prints.  It lives under unitOperations because propertyOps may include
    unitOperations and not the reverse (bin/curate/check_layering.py).

    Stable evaluation of a, b, a - b (u = Ha): u < 1e-3 the series
    (a = 1 + u^2/3 - u^4/45, b = 1 - u^2/6 + 7u^4/360, a - b = u^2/2 - u^4/24);
    1e-3 <= u <= 20 the direct forms with a - b = u tanh(u/2) (never the
    difference of two near-equal numbers); u > 20 only b changes,
    b = 2u e^-u / (1 - e^-2u) (no overflow of sinh).
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"

namespace Choupo {
namespace packed {

struct LinearFilmInput
{
    scalar D_A    = 0.0;   // m2/s liquid diffusivity of A (> 0)
    scalar kL     = 0.0;   // m/s physical liquid coefficient (> 0; 0 refused)
    scalar kG     = 0.0;   // m/s gas film on concentration (>= 0; +inf = no gas resistance)
    scalar kprime = 0.0;   // 1/s pseudo-first-order constant (>= 0)
    scalar mc     = 0.0;   // C_G^I / C_I (> 0)
    scalar CGb    = 0.0;   // gas bulk concentration
    scalar Cb     = 0.0;   // liquid bulk concentration
};

struct FilmCoefficients
{
    scalar a      = 1.0;   // Ha coth Ha
    scalar b      = 1.0;   // Ha / sinh Ha
    scalar aMinusB = 0.0;  // Ha tanh(Ha/2)
};

struct LinearFilmResult
{
    scalar delta = 0.0;    // film thickness D/kL, m
    scalar Ha = 0.0, a = 1.0, b = 1.0, aMinusB = 0.0;
    scalar CI = 0.0;
    scalar J0 = 0.0, Jdelta = 0.0;
    scalar consumed = 0.0;
    scalar E = 0.0;        // J0 / (kL (CI - Cb)), meaningful when EDefined
    bool   EDefined = false;
    scalar E_zeroBulk = 0.0;   // = a
};

//  The stable evaluation, exposed for the electrolyte film and the card.
//  u >= 0 required (throws std::invalid_argument otherwise).
FilmCoefficients filmCoefficients(scalar Ha);

//  The direct (textbook) forms, for continuity checks only.
FilmCoefficients filmCoefficientsDirect(scalar Ha);

//  Throws std::runtime_error naming the cause (kL <= 0, D <= 0, k' < 0, mc <= 0).
LinearFilmResult linearReactiveFilm(const LinearFilmInput& in);

} // namespace packed
} // namespace Choupo
