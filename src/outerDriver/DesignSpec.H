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
    Choupo::DesignSpec

Description
    A design specification: wrap the simulator with an outer
    Newton-ND that MANIPULATES one or more case-level $variables and
    TARGETS one or more KPI / stream values.  The number of unknowns
    equals the number of targets.

    This driver only works on cases whose flowsheetDict declares a
    top-level `variables {... }` block --- because the manipulated
    quantities are NAMED variables, not dotted paths.  See `system/
    flowsheetDict` in the bundled designSpec tutorials for the
    canonical pattern.

    Dict syntax (system/outerDict)
    ------------------------------
        type    designSpec;

        manipulate
        (
            { variable A;    initial 17;   min 5;   max 30;  unit m2;  }
            { variable B;                  min 1;   max 9;  }   // no `initial`: starts at the case's B
            { variable P_1;  initial 100;  min 50;  max 160; unit kPa; }
            { variable f_PX; complement f_HP; min 0.3; max 0.7; }   // writes f_HP = 1 - f_PX too (C767)
        );

        targets
        (
            // Value-target form: a computed quantity must equal a
            // literal.  `value` and `tol` carry their own unit
            // suffixes (parser converts to canonical SI; cross-checks
            // them against the path's expected dimensions when
            // available).
            { path  productConc.F_mass;   value 0.3125 kg/s;   tol 1e-3 kg/s; }

            // Equality-target form: two computed quantities
            // must be equal.  Used for inter-effect mass closure,
            // recycle balancing, etc.
            { lhs   V1.F_mass;   rhs   effect2.F_cond;         tol 1e-4 kg/s; }

            // Largest-of form (DEV.md 4c C69): the LARGEST of several
            // computed quantities must equal a literal.  With quantities
            // that each fall as the manipulated variable grows, it solves
            // the SMALLEST value at which every one is within the bound --
            // without the author naming in advance which one binds.  The
            // design point names the one that did.  max() has a kink where
            // the largest changes hands; the Newton is smooth everywhere
            // else, and a kink AT the answer (two equal maxima) is said.
            { largestOf ( Bed1.dP_over_allowable  Bed2.dP_over_allowable );
              value 1;   tol 0.002; }
        );

        options
        {
            maxIter  50;
            tolF     1.0;            // |F|_2 < 1  means each residual ~ tol
            fdStep   1.0e-4;
        }

        report
        {
            file     designspec_history.csv;
        }

    The manipulated $A propagates LIVE to every unit op that read
    `area $A;` (or any other field).  No paths, no broadcasting ---
    the dict reference is the broadcast.

    Algorithm
        1.  Read the spec.  Validate dim(manipulate) == dim(targets).
        2.  x0 = [initial_i for each manipulate], converted to SI from
            the optional `unit` suffix on each entry.
        3.  F(x) := clone flowsheetDict, write x[i] to
            variables.<name_i>, run simulator, then for each target j
                value-target:   residual[j] = (resp(path) - value) / tol
                equality-target:residual[j] = (resp(lhs)  - resp(rhs)) / tol
            All quantities in canonical SI.
        4.  newtonND(F, x0).
        5.  At convergence: replay simulator at x*, emit structured
            result JSON, write CSV history.

    Limitations (first cut)
      * Variable must exist as a scalar entry in the case's
        `variables {... }` block.
      * Box bounds advisory: x clipped after every step.
      * No regularisation for under/over-determined systems --- caller
        supplies n equations + n unknowns.
\*---------------------------------------------------------------------------*/

#pragma once

#include "OuterDriver.H"

#include <string>
#include <vector>

namespace Choupo {

class DesignSpec : public OuterDriver
{
public:
    explicit DesignSpec(const DictPtr& outerDict);

    const std::string& type() const override { return type_; }
    //  Honoured in `run()`: the chain is built from `postDict_` and run on
    //  the replay at the design point, before `setFinalResult`, exactly as
    //  `OptimizationDriver` does at its optimum.
    std::string postDictPolicy() const override
    { return "applied on the REPRESENTATIVE pass (the replay at the"
             " design point), before the reports"; }
    int                run () override;
    //  The result block is main.cpp's to write, after the reports{} chain
    //  (OuterDriver.H, emitsRepresentativeJson).
    bool emitsRepresentativeJson() const override { return false; }

private:
    inline static const std::string type_ = "designSpec";

    void applyVariables_(const sVector& x, Dictionary& clone,
                         StreamOverrides& ov) const;

    struct Manipulate
    {
        std::string variable;   // name in the case's `variables {... }` block
        scalar      initial = 0;   // canonical SI (post unit-suffix conversion)
        bool        hasInitial = false;   // else the case's value (C435)
        std::string complement;          // C767: a case variable the driver sets to 1 - x
        scalar      lo;
        scalar      hi;
    };

    // Three flavours of target:
    //   Value:     resp(path) ==  value                (path + value)
    //   Equality:  resp(lhs)  ==  resp(rhs)            (lhs + rhs, no value)
    //   LargestOf: max_k resp(paths[k]) == value       (largestOf + value)
    // All share `tol` as the residual normaliser (so |F|_2 ~ 1 means
    // each constraint is satisfied to within tol).
    struct Target
    {
        enum class Kind { Value, Equality, LargestOf } kind = Kind::Value;
        std::string path;       // Value form
        std::vector<std::string> paths;   // LargestOf form
        std::string lhs;        // Equality form
        std::string rhs;        // Equality form
        scalar      value = 0;  // canonical SI
        scalar      tol   = 1.0;
    };

    //  The largest of a LargestOf target's quantities in one result, and a
    //  second one within `tol` of it (empty when none): the kink of max().
    struct Largest { std::string path; scalar value = 0.0; std::string tiedWith; };
    static Largest largestOf(const SimulationResult& r, const Target& tg);

    std::vector<Manipulate>  vars_;
    std::vector<Target>      targets_;

    int      maxIter_   = 50;
    scalar   tolF_      = 1.0e-6;
    scalar   fdStep_    = 1.0e-4;
    std::string reportFile_ = "designspec_history.csv";
};

} // namespace Choupo
