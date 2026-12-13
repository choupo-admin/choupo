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

Description
    The P-T phase envelope of a MIXTURE at fixed feed composition: the bubble
    curve (V/F -> 0) and the dew curve (V/F -> 1) traced in the (T, P) plane,
    emitted as a long-form CSV

        P_Pa,T_K,curve

    with `curve` in { bubble, dew } and, on a traced envelope, one row each
    for { critical, cricondenbar, cricondentherm }.

    WHAT THIS IS FOR, AND WHY THE HARD PART IS THE POINT.  An envelope is
    drawn to find two features: the CRICONDENTHERM (the highest temperature at
    which any liquid can exist -- what a pipeline is designed against) and the
    retrograde region between it and the critical point, where a gas
    CONDENSES on being depressurised.  Both live at the nose, and both are
    exactly where a naive trace fails.

    THE GEOMETRY, stated plainly because it decides the method.  Marching P
    and solving for T works on the bubble branch: T_bubble(P) is single-valued
    up to the critical point.  It does NOT work on the dew branch.  Above the
    cricondenbar there is no dew point at all, and below it there are TWO dew
    temperatures at one pressure -- the retrograde pair.  Marching T and
    solving for P has the mirror problem at the cricondentherm.  Either way a
    single-specification march dies at a turning point, and at the critical
    point the two branches merge and the Jacobian degenerates.

    A BRANCH STARTS AT ITS FIRST CONVERGED PRESSURE (EX-01, 2026-11-15).  The
    march keeps trying a branch until one pressure converges -- a light feed's
    bubble line lies below the solvers' 200 K bracket at low pressure -- and
    reports every pressure tried below that point; only after it does a
    failure END the branch.  A branch "never started" only when no pressure
    in the range converged.

    TWO ROUTES, CHOSEN BY THE PACKAGE AND ANNOUNCED (C682 S3).

    (1) TRACED.  When ONE equation of state prices both phases (a phi-phi
    package) the boundary of the feed is one line with a critical point on
    it, and the op follows it with saturationLine::trace: Michelsen's
    continuation with a switching specification variable (Michelsen, Fluid
    Phase Equilib. 4 (1980) 1; Michelsen & Mollerup 2007, Ch. 12).  The line
    goes up the bubble side, over the critical point and down the dew side;
    the CRITICAL POINT, the CRICONDENBAR and the CRICONDENTHERM are computed
    quantities of the line (diagnostics `critical_T_K`, `critical_P_bar`,
    `cricondenbar_bar`, `cricondenbar_T_K`, `cricondentherm_K`,
    `cricondentherm_P_bar`; CSV rows with `curve` = critical, cricondenbar,
    cricondentherm).  Every point is handed to the stability certificate of
    the saturation units before it is drawn.  `pressure { from; }` is where
    the drawing begins and ends; `to` and `n` do not limit a traced line, and
    the temperatures at `from` and `to` are read off it (`bubble_first_K`,
    `bubble_last_K`, `dew_first_K`, `dew_last_K`; a `*_second_K` beside one
    of them is the second point of that kind at the same pressure, between
    the critical pressure and the cricondenbar).

    (2) MARCHED.  Any other package prices its two phases with two models
    and has no critical point between them (Michelsen & Mollerup p. 270):
    the line simply ends.  The op marches pressure as described above,
    traces each branch as far as its specification remains single-valued,
    DETECTS where the march stops, and says so naming the PHYSICS rather
    than the solver.  The last converged point on each branch is reported as
    a stopping point, never a cricondentherm.  The same march is the
    announced fallback when the kernel finds no starting point.

    Dictionary form:

        {
            name        envelope;
            type        phaseEnvelope;
            composition { methane 0.85; ethane 0.10; nPropane 0.05; }
            pressure    { from 1 bar;  to 60 bar;  n 60; }
            output      { file envelope.csv; }
        }

    The bubble solve is `BubblePoint::compute`, the dew solve
    `DewPoint::compute` -- the SAME routines the `bubbleT` and `dewT` units
    call.  Neither residual is written a second time here.
\*---------------------------------------------------------------------------*/

#ifndef Choupo_PhaseEnvelope_H
#define Choupo_PhaseEnvelope_H

#include "propertyOps/PropertyOperation.H"

#include <map>
#include <string>
#include <vector>

namespace Choupo {

class PhaseEnvelope : public PropertyOperation
{
public:
    const std::string& type() const override { return type_; }

    int run(const DictPtr& dict,
            const ThermoPackage& thermo,
            int verbosity) override;

    std::map<std::string, scalar> diagnostics() const override { return diag_; }

    //  THE ENVELOPE AS A TABLE AND A FIGURE (C480): `envelope`, T [K], P [bar]
    //  and the branch (family 0 bubble, 1 dew) -- the rows the CSV holds (which
    //  stays in Pa) -- drawn as the P-T envelope.
    std::vector<PublishedTable> publishedTables() const override { return tables_; }
    std::string defaultViews(const std::string& opName) const override;

    //  DERIVED FROM WHAT THIS RUN PUBLISHED, never a fixed list.  The two
    //  `*_stopped_bar` keys exist only when a branch actually stopped, and a
    //  headline naming a key the run did not produce is a claim about a path
    //  that was not taken.  (The engine refuses that outright, and refused
    //  the first version of this class -- correctly.)
    std::vector<std::string> headline() const override
    {
        std::vector<std::string> h;
        for (const char* k : { "critical_T_K", "critical_P_bar",
                               "cricondenbar_bar", "cricondentherm_K",
                               "bubble_points", "dew_points",
                               "bubble_stopped_bar", "dew_stopped_bar",
                               "bubble_first_bar", "dew_first_bar" })
            if (diag_.count(k)) h.push_back(k);
        return h;
    }

private:
    //  The traced route (phi-phi).  False, having announced why, when the
    //  kernel has no starting point: the caller marches.
    bool traceByContinuation(const DictPtr& dict, const ThermoPackage& thermo,
                             const sVector& z, scalar P0, scalar P1);

    std::string type_ = "phaseEnvelope";
    std::map<std::string, scalar> diag_;
    std::vector<PublishedTable> tables_;
    bool hasBub_ = false, hasDew_ = false;
    bool traced_ = false, closed_ = false;
    bool hasCritical_ = false, hasMaxP_ = false, hasMaxT_ = false;
};

} // namespace Choupo

#endif
