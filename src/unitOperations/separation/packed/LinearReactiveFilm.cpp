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
\*---------------------------------------------------------------------------*/

#include "LinearReactiveFilm.H"

#include <algorithm>
#include <cmath>
#include <limits>
#include <stdexcept>

namespace Choupo {
namespace packed {

FilmCoefficients filmCoefficients(scalar u)
{
    if (!(u >= 0.0))
        throw std::invalid_argument("linearReactiveFilm: Ha must be >= 0");
    FilmCoefficients c;
    if (u == 0.0) return c;                       // a = b = 1, a - b = 0
    const scalar u2 = u * u;
    if (u < 1.0e-3)
    {
        const scalar u4 = u2 * u2;
        c.a       = 1.0 + u2 / 3.0 - u4 / 45.0;
        c.b       = 1.0 - u2 / 6.0 + 7.0 * u4 / 360.0;
        c.aMinusB = u2 / 2.0 - u4 / 24.0;
        return c;
    }
    c.a       = u / std::tanh(u);
    c.aMinusB = u * std::tanh(0.5 * u);
    if (u <= 20.0)
        c.b = u / std::sinh(u);
    else
        c.b = 2.0 * u * std::exp(-u) / (1.0 - std::exp(-2.0 * u));
    return c;
}

FilmCoefficients filmCoefficientsDirect(scalar u)
{
    FilmCoefficients c;
    c.a       = u / std::tanh(u);
    c.b       = u / std::sinh(u);
    c.aMinusB = u * std::tanh(0.5 * u);
    return c;
}

LinearFilmResult linearReactiveFilm(const LinearFilmInput& in)
{
    if (!(in.kL > 0.0))
        throw std::runtime_error(
            "linearReactiveFilm: no liquid film: kL <= 0, so Ha = sqrt(k' D)/kL "
            "is undefined.  Give a positive liquid mass-transfer coefficient.");
    if (!(in.D_A > 0.0))
        throw std::runtime_error("linearReactiveFilm: D_A must be > 0.");
    if (!(in.kprime >= 0.0))
        throw std::runtime_error("linearReactiveFilm: k' must be >= 0.");
    if (!(in.mc > 0.0))
        throw std::runtime_error("linearReactiveFilm: mc = C_G^I/C_I must be > 0.");
    if (!(in.kG >= 0.0))
        throw std::runtime_error("linearReactiveFilm: kG must be >= 0.");

    LinearFilmResult r;
    r.delta = in.D_A / in.kL;
    r.Ha    = std::sqrt(in.kprime * in.D_A) / in.kL;
    const FilmCoefficients c = filmCoefficients(r.Ha);
    r.a = c.a; r.b = c.b; r.aMinusB = c.aMinusB;

    if (std::isinf(in.kG))
        r.CI = in.CGb / in.mc;                     // no gas resistance
    else
        r.CI = (in.kG * in.CGb + in.kL * r.b * in.Cb)
             / (in.kG * in.mc  + in.kL * r.a);
    r.J0       = in.kL * (r.a * r.CI - r.b * in.Cb);
    r.Jdelta   = in.kL * (r.b * r.CI - r.a * in.Cb);
    r.consumed = in.kL * r.aMinusB * (r.CI + in.Cb);
    r.E_zeroBulk = r.a;
    const scalar dC = r.CI - in.Cb;
    r.EDefined = std::fabs(dC) > 1.0e-12 * std::max(std::fabs(r.CI), std::fabs(in.Cb));
    r.E = r.EDefined ? r.J0 / (in.kL * dC) : 0.0;
    return r;
}

} // namespace packed
} // namespace Choupo
