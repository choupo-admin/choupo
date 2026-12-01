/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
-------------------------------------------------------------------------------
License
    This file is part of Choupo (GPL-3.0-or-later).

    SPDX-License-Identifier: GPL-3.0-or-later
-------------------------------------------------------------------------------
Class
    Choupo::MinimumRefluxOp

Description
    The boundary value method of `unitOperations/distillation/MinimumReflux.H`
    as a bench (C582 slice 1): BEFORE any column is run, whether a declared
    product pair can be made at all from a feed, the smallest reflux ratio
    that makes it, and the stage count and feed stage at a declared multiple
    of it -- on the case's own K-values, under constant molar overflow, for a
    homogeneous binary or ternary.  Source: Doherty & Malone, Conceptual
    Design of Distillation Systems (2001), Secs. 4.2, 4.3 and 5.5.

        {
            name    rmin;
            type    minimumReflux;
            state   { P 1 atm; }
            feed       { composition { methanol 0.40; isopropanol 0.20; water 0.40; }  q 1; }
            distillate { methanol 0.99; water 0.005; }   // nComponents - 1 fractions
            bottoms    { methanol 0.005; }               // exactly ONE fraction; the rest is the balance
            refluxFactor 1.5;                            // OR refluxRatio <r>; no default: refused with the reason
            scan      { n 60; }                          // optional
            tolerance { r 1e-4; pinch 1e-9; }            // optional
            maxStages 400;                               // optional
        }

    `relativeVolatility { hexane 2.37; heptane 1; }` replaces the package by
    constant relative volatilities on the names it lists (no `state`, no
    property read): the arithmetic of a textbook check value.

    Published (diagnostics): `feasible`, `feasibleWindows`, `D_F`, `B_F`,
    `r_min`, `tau_min`, `s_min`, `VB_F_min` (Eq. 4.69), `controllingPinch`
    (0 the two pinches coincide, 1 one profile ends on the other, 2 a jump:
    tangent pinch suspected), `marchesNotEnded`; at the
    operating reflux `r`, `r_over_r_min`, `s`, `N_rect`, `N_strip`, `N_total`, `feedStage`,
    `crossings` (ternary); for a binary with q = 1 also `r_min_closedForm` (Eq. 4.59
    at the feed pinch).  The distance between the profiles just below r_min
    and the difference to the closed form are printed, not published: they
    are residuals of a bisection, not results.

    Tables: `scan`, `stripping_min`, `rectifying_min`, `stripping`,
    `rectifying`, `pinches`, `points`, `outline` (and `equilibrium` for a
    binary), each with the columns `X`, `Y` a figure draws: the equilateral
    picture of the ternary view (first component on top, second left, third
    right) or, for a binary, x and y of the light component.
\*---------------------------------------------------------------------------*/
/* SPDX-License-Identifier: GPL-3.0-or-later */

#pragma once

#include "PropertyOperation.H"
#include "core/PublishedTable.H"

#include <map>
#include <string>
#include <vector>

namespace Choupo {

class MinimumRefluxOp : public PropertyOperation
{
public:
    MinimumRefluxOp() = default;

    const std::string& type() const override { return type_; }

    int run(const DictPtr& dict,
            const ThermoPackage& thermo,
            int verbosity) override;

    std::map<std::string, scalar> diagnostics() const override { return diag_; }
    //  Derived from what THIS run produced: an infeasible product pair has
    //  no r_min, and its headline is the verdict.
    std::vector<std::string> headline() const override
    {
        if (!found_) return { "feasible" };
        if (!hasDesign_) return { "r_min", "feasible" };
        return { "r_min", "N_total", "feedStage", "feasible" };
    }
    std::vector<PublishedTable> publishedTables() const override { return tables_; }
    std::string defaultViews(const std::string& opName) const override;

private:
    inline static const std::string type_ = "minimumReflux";
    std::map<std::string, scalar>   diag_;
    std::vector<PublishedTable>     tables_;
    bool binary_ = false;
    bool hasDesign_ = false;
    bool found_ = false;
    std::string title_;
};

} // namespace Choupo
