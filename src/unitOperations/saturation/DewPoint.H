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
    Choupo::DewPoint

Description
    Dew-T calculation:  given vapour composition y and pressure P,
    find T such that  Σ y_i / K_i(T) = 1  (the first liquid drop).

    With non-ideal γ the K's depend on x, which is unknown a priori.
    We therefore wrap an outer composition loop (initial x = y) around
    the temperature search.  For ideal solution this collapses to one
    pass.

    NEAR THE CRITICAL POINT THE ANSWER IS READ ON THE PHASE ENVELOPE (C682
    S2).  On a phi-phi package a dew temperature the verdict refuses is
    located on the traced phase boundary of the vapour's composition
    (saturationOnEnvelope, BubblePoint.H): between the critical pressure and
    the cricondenbar a vapour has TWO dew temperatures, and both are
    returned.  The DEW PRESSURE at a given temperature (`pressure`; the unit
    reads `operation { T ...; }` in place of `P`) is always read on the
    envelope: between the critical temperature and the cricondentherm it has
    two roots, the ordinary dew point and the retrograde one above it.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Dictionary.H"
#include "solver/NewtonRaphson.H"
#include "thermo/ThermoPackage.H"
#include "unitOperations/UnitOperation.H"
#include "unitOperations/saturation/BubblePoint.H"

#include <functional>
#include <map>
#include <string>
#include <vector>

namespace Choupo {

class DewPoint : public UnitOperation
{
public:
    DewPoint() = default;

    const std::string& type() const override { return type_; }

    int solve(const DictPtr& dict,
              const ThermoPackage& thermo,
              int verbosity) override;

    std::map<std::string, scalar> kpis() const override { return kpis_; }

    //  THE SOLVER, REACHABLE WITHOUT THE UNIT.  Mirrors
    //  `BubblePoint::compute`, and exists for the same reason: a caller that
    //  needs a dew temperature -- the phase-envelope op is the first -- must
    //  not carry a second copy of the residual sum(y_i/K_i) = 1.  Two homes
    //  for one equation is the arity sin, and this one would drift silently:
    //  both copies would still converge, to slightly different curves.
    //
    //  `T_init = 0` lets the routine pick a mole-fraction-weighted Tb guess,
    //  exactly as the unit does.
    struct Result
    {
        scalar  T          = 0.0;   // dew-point temperature      [K]
        sVector x;                  // equilibrium liquid comp.   [-]
        int     outerIterations = 0;
        int     newtonIterations = 0;
        bool    converged  = false;
        scalar  compDelta  = 0.0;   // |dx|_2 at the last outer sweep
        //  Why `converged` is false, in the physics' words, when the solver
        //  knows ("" otherwise): a trivial one-root point, or an incipient
        //  liquid that did not settle (near the critical point).
        std::string note;
        //  C682 S2: the fast path was refused and the point was read on the
        //  traced phase envelope; `roots` holds EVERY crossing of the
        //  pressure with its kind, T and x above are the published dew root
        //  (saturationOnEnvelope::primary).
        bool onEnvelope = false;
        std::vector<saturationOnEnvelope::Root> roots;
    };

    //  `onOuter(iteration, T, |dx|_2)` lets the UNIT keep its console trace
    //  and its residual history without the loop existing twice.  Absent, the
    //  routine is silent -- which is what the envelope op wants, since it
    //  calls this once per pressure step.
    using OuterTrace = std::function<void(int, scalar, scalar)>;

    static Result compute(const ThermoPackage& thermo,
                          const sVector&       y,
                          scalar               P,
                          scalar               T_init = 0.0,
                          const OuterTrace&    onOuter = nullptr,
                          const solver::NROptions* nroOverride = nullptr);

    //  THE DEW PRESSURE of a vapour y at T (C682 S2), read on the traced
    //  phase envelope of y.  Phi-phi packages only (a gamma-phi package has
    //  no dew-pressure routine yet and is refused by name).  `P` is the
    //  published root (the lowest pressure unless `P_hint` > 0 names the
    //  neighbourhood); `roots` holds every crossing with its kind.
    struct PressureResult
    {
        scalar  P = 0.0;            // dew pressure       [Pa]
        sVector x;                  // incipient liquid   [-]
        bool    converged = false;
        std::vector<saturationOnEnvelope::Root> roots;
        std::string note;           // the envelope traced, or the named refusal
    };

    static PressureResult pressure(const ThermoPackage& thermo,
                                   const sVector&       y,
                                   scalar               T,
                                   scalar               P_hint = 0.0);

private:
    inline static const std::string type_ = "dewT";
    std::map<std::string, scalar>   kpis_;
};

} // namespace Choupo
