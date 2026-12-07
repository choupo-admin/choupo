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
Struct
    Choupo::Interval

Description
    A closed interval [lo, hi] of doubles with OUTWARD WIDENING, the
    arithmetic of the stability certificate (solver/StabilityCertificate.H;
    Theory Guide \\ref{sec:stability-certificate}).  An operation returns an
    interval that CONTAINS every real result of the operands' real values.

    What makes that true, and what is assumed:

      + - * /   are evaluated in IEEE-754 round-to-nearest and each end is
                then moved ONE ulp outward (std::nextafter).  Round-to-nearest
                errs by at most half an ulp, so the result is an enclosure
                whatever the rounding mode control of the platform
                (WebAssembly has none).  No assumption.
      exp, log  the C library's value is ASSUMED accurate to 1 ulp and each
                end is moved TWO ulp outward.  This is an assumption about
                libm, not a proof; every certificate prints it.

    Header-only, no state.  It lives in core/ because both the activity
    models (thermo/) and the certifier (solver/) use it and solver/ already
    includes thermo/.  This file must not be compiled with a value-unsafe
    floating-point option (no -ffast-math).

\*---------------------------------------------------------------------------*/

#pragma once

#include <algorithm>
#include <cmath>
#include <limits>

namespace Choupo {

struct Interval
{
    double lo = 0.0;
    double hi = 0.0;

    Interval() = default;
    Interval(double v) : lo(v), hi(v) {}                 // a stored double, exact
    Interval(double a, double b) : lo(a), hi(b) {}

    double width() const { return hi - lo; }
    double mid() const { return 0.5 * (lo + hi); }

    static double down(double v)
    {
        return std::nextafter(v, -std::numeric_limits<double>::infinity());
    }
    static double up(double v)
    {
        return std::nextafter(v, std::numeric_limits<double>::infinity());
    }
    static Interval entire()
    {
        return Interval(-std::numeric_limits<double>::infinity(),
                        std::numeric_limits<double>::infinity());
    }
};

inline Interval operator+(const Interval& a, const Interval& b)
{
    return Interval(Interval::down(a.lo + b.lo), Interval::up(a.hi + b.hi));
}

inline Interval operator-(const Interval& a, const Interval& b)
{
    return Interval(Interval::down(a.lo - b.hi), Interval::up(a.hi - b.lo));
}

inline Interval operator-(const Interval& a)
{
    return Interval(-a.hi, -a.lo);
}

inline Interval operator*(const Interval& a, const Interval& b)
{
    const double p1 = a.lo * b.lo, p2 = a.lo * b.hi;
    const double p3 = a.hi * b.lo, p4 = a.hi * b.hi;
    if (p1 != p1 || p2 != p2 || p3 != p3 || p4 != p4) return Interval::entire();
    return Interval(Interval::down(std::min(std::min(p1, p2), std::min(p3, p4))),
                    Interval::up(std::max(std::max(p1, p2), std::max(p3, p4))));
}

//  A divisor that contains zero has no bounded quotient: the whole line.
inline Interval operator/(const Interval& a, const Interval& b)
{
    if (!(b.lo > 0.0) && !(b.hi < 0.0)) return Interval::entire();
    const double q1 = a.lo / b.lo, q2 = a.lo / b.hi;
    const double q3 = a.hi / b.lo, q4 = a.hi / b.hi;
    if (q1 != q1 || q2 != q2 || q3 != q3 || q4 != q4) return Interval::entire();
    return Interval(Interval::down(std::min(std::min(q1, q2), std::min(q3, q4))),
                    Interval::up(std::max(std::max(q1, q2), std::max(q3, q4))));
}

inline Interval intersect(const Interval& a, const Interval& b)
{
    return Interval(std::max(a.lo, b.lo), std::min(a.hi, b.hi));
}

//  libm ASSUMED within 1 ulp; widened by 2.
inline Interval iexp(const Interval& a)
{
    return Interval(std::max(0.0, Interval::down(Interval::down(std::exp(a.lo)))),
                    Interval::up(Interval::up(std::exp(a.hi))));
}

//  ln of an interval; an end at or below zero gives -infinity there.
inline Interval ilog(const Interval& a)
{
    const double ninf = -std::numeric_limits<double>::infinity();
    return Interval(a.lo > 0.0 ? Interval::down(Interval::down(std::log(a.lo))) : ninf,
                    a.hi > 0.0 ? Interval::up(Interval::up(std::log(a.hi))) : ninf);
}

//  The range of y ln y on [a, b], 0 <= a <= b, in closed form: the function
//  is convex with its minimum -1/e at y = 1/e, so the maximum is at an end
//  and the minimum is at an end unless 1/e lies inside.  y ln y = 0 at y = 0.
inline Interval iylny(const Interval& y)
{
    auto f = [](double v) -> Interval
    {
        if (v <= 0.0) return Interval(0.0);
        return Interval(v) * ilog(Interval(v));
    };
    const Interval fa = f(y.lo), fb = f(y.hi);
    double lo = std::min(fa.lo, fb.lo);
    const double hi = std::max(fa.hi, fb.hi);
    const double eLo = Interval::down(Interval::down(std::exp(-1.0)));
    const double eHi = Interval::up(Interval::up(std::exp(-1.0)));
    if (y.lo <= eHi && y.hi >= eLo) lo = std::min(lo, -eHi);   // -1/e >= -eHi
    return Interval(lo, hi);
}

} // namespace Choupo
