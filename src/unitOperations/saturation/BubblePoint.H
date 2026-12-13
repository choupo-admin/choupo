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
Class
    Choupo::BubblePoint

Description
    Bubble-T calculation:  given liquid composition x and pressure P,
    find T such that  Σ K_i(T, x) · x_i = 1  (the first vapour bubble).

    With ideal solution (γ = 1) the equation is monotone in T and is
    solved by a 1-D Newton-Raphson with bracket bisection fall-back.
    With NRTL/Wilson, the activity coefficients are evaluated at the
    *given* x (which does not change during the search), so the residual
    is still a one-variable function f(T).

    Bubble-P  (given x and T, find P) is the programmatic core `pressure`
    (DEV.md 4c C92, the pressurised liquid store's design pressure); in the
    Raoult limit it is simply
        P = Σ x_i γ_i(x,T) Psat_i(T)
    and in general it iterates the incipient vapour at every trial P.

    NEAR THE CRITICAL POINT THE ANSWER IS READ ON THE PHASE ENVELOPE (C682
    S2).  The searches above are the FAST path and are kept as they were.
    When the verdict refuses their answer on a phi-phi package (one equation
    of state for both phases), the routine traces the phase boundary of the
    given composition (saturationLine, Michelsen & Mollerup 2007 Ch. 12) and
    reads the saturation point at the requested pressure (or temperature)
    off the line: the crossing of the requested kind, every crossing with its
    kind when there is more than one, or a named refusal that quotes the
    cricondenbar (cricondentherm) when the line never reaches the request.
    The run says so: "fast path refused (...); the point was located on the
    traced phase envelope".  `saturationOnEnvelope` below is the ONE home of
    that fallback; DewPoint calls the same function.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Dictionary.H"
#include "core/Types.H"
#include "thermo/ThermoPackage.H"
#include "unitOperations/UnitOperation.H"
#include "unitOperations/saturation/SaturationLine.H"

#include <map>
#include <string>
#include <vector>

namespace Choupo {

//  THE FALLBACK OF THE SATURATION ROUTINES (C682 S2), one home for bubble
//  and dew, temperature and pressure.
namespace saturationOnEnvelope {

struct Root
{
    scalar  T = 0.0;                //  [K]
    scalar  P = 0.0;                //  [Pa]
    sVector incipient;              //  the other phase, mole fractions
    saturationLine::Kind kind = saturationLine::Kind::bubble;
    scalar  residual = 0.0;         //  max|f| of the line's equations there
    int     newtonIterations = 0;
};

struct Located
{
    //  Every crossing of the request by the traced line, in the order of the
    //  line, each with its kind; `asked` indexes those of the requested kind
    //  that the saturation verdict certified.
    std::vector<Root>        roots;
    std::vector<std::size_t> asked;
    //  When `asked` is empty: why, in the physics' words (the cricondenbar or
    //  cricondentherm quoted when the line ends below the request).
    std::string refusal;
    //  What was traced: points, critical point, the two maxima.
    std::string envelope;
};

const char* kindName(saturationLine::Kind k);

//  Trace the phase boundary of `z` and read it at `value` (a pressure [Pa]
//  or a temperature [K]).  Never throws for a line that cannot be traced:
//  that is a refusal with the kernel's own sentence.
Located locate(const ThermoPackage& thermo, const sVector& z,
               saturationLine::Kind kind, saturationLine::Target target,
               scalar value);

//  The index in `roots` the routine publishes as its ONE number when several
//  crossings of the requested kind exist: the nearest to `hint` when the
//  caller gave one (> 0), otherwise the ordinary branch -- the highest
//  temperature at a given pressure, the lowest pressure at a given
//  temperature (the other is the retrograde root).
std::size_t primary(const Located& l, saturationLine::Target target, scalar hint);

//  "bubble point at 236.0738 K; dew point at ..." for the announcement.
std::string describe(const Located& l, saturationLine::Target target);

//  wilsonK (thermo/SaturationCurves.H) divides Component::Pc(), which is in
//  BAR, by its pressure argument.  This is the one place the saturation
//  routines convert: they hold P in pascal and hand it over in bar, so the
//  seed is Wilson's K itself and not 1e-5 of it.
sVector wilsonSeed(const ThermoPackage& thermo, scalar T, scalar P_Pa);

} // namespace saturationOnEnvelope

class BubblePoint : public UnitOperation
{
public:
    BubblePoint() = default;

    const std::string& type() const override { return type_; }

    int solve(const DictPtr& dict,
              const ThermoPackage& thermo,
              int verbosity) override;

    std::map<std::string, scalar> kpis() const override { return kpis_; }

    // Programmatic core, used internally by solve() and by clients that
    // need an in-process bubble-T evaluation without the UnitOperation
    // wrapper (notably BatchStill, which calls this once per RK4 stage
    // evaluation).  Returns the bubble temperature T_bubble and the
    // equilibrium vapour composition y.  Pass T_init = 0 to let the
    // routine pick a mole-fraction-weighted Tb guess.
    struct Result
    {
        scalar  T          = 0.0;   // bubble-point temperature  [K]
        sVector y;                  // vapour composition         [-]
        int     iterations = 0;
        bool    converged  = false;
        scalar  residual   = 0.0;
        std::string note;           // why not converged, in physics' words ("" if unknown)
        //  C682 S2: set when the fast path was refused and the point was read
        //  on the traced phase envelope.  `roots` then holds EVERY crossing
        //  of the pressure with its kind (bubble or dew); T and y above are
        //  the bubble crossing.
        bool onEnvelope = false;
        std::vector<saturationOnEnvelope::Root> roots;
    };

    static Result compute(const ThermoPackage& thermo,
                          const sVector&       x,
                          scalar               P,
                          scalar               T_init = 0.0);

    //  THE BUBBLE PRESSURE (DEV.md 4c C92): given x and T, the P at which
    //  sum_i K_i(T, P, x, y) x_i = 1, the incipient vapour y ITERATED to its
    //  own composition at every trial pressure (y = K x / sum K x, started
    //  from the package's ideal K -- Psat/P, or H/P for a Henry solute --
    //  so the vapour's fugacity is never evaluated at y = x, where the EoS
    //  can hand the "vapour" a liquid-like root; `compute` iterates the same
    //  vapour from the same seed, so the two round-trip, EX-04).  Bisection on ln P between 0.01 bar and
    //  a pressure at which the sum falls below one, to 1e-10 relative.
    //  `belowFloor` when the liquid does not boil even at 0.01 bar (P then
    //  carries that floor); `converged` false when no pressure up to
    //  10 kbar makes the sum fall below one.
    struct PressureResult
    {
        scalar  P          = 0.0;   // bubble pressure   [Pa]
        sVector y;                  // incipient vapour  [-]
        bool    converged  = false;
        bool    belowFloor = false;
        //  C682 S2 (phi-phi): the bisection's answer was refused and the
        //  pressure was read on the traced phase envelope; `roots` holds
        //  every crossing of the temperature with its kind, `note` the
        //  announcement or the named refusal.
        bool    onEnvelope = false;
        std::vector<saturationOnEnvelope::Root> roots;
        std::string note;
    };

    static PressureResult pressure(const ThermoPackage& thermo,
                                   const sVector&       x,
                                   scalar               T,
                                   scalar               P_start);

private:
    inline static const std::string type_ = "bubbleT";
    std::map<std::string, scalar>   kpis_;
};

} // namespace Choupo
