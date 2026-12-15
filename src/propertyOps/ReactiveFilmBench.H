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
    Choupo::ReactiveFilmBench

Description
    The PROPS BENCH for the linear reactive liquid film (props operation
    `reactiveFilm`).  It reads declared lesson knobs, calls
    packed::linearReactiveFilm and publishes the numbers.  THE PHYSICS IS NOT
    HERE: it is in unitOperations/separation/packed/LinearReactiveFilm.
    The knobs are "declared (bench), not a property of any liquid"; no engine
    unit reads them.  Concentrations are in mol/m3 by convention (the film
    is linear, the bench is scale-free).

    THE OPERATION DICT

        {
            name testB;  type reactiveFilm;
            D_A 2e-9;  kL 2e-4;  kG 1e-2;  kprime 80;  mc 0.02;
            CGb 0.10;  Cb 1.00;
            // gasResistance none;           // optional: kG = infinity
            // continuity yes;               // optional: print the branch jumps
            sweep { Ha ( 0.01 100 ); points 41; Cb ( 0 1.0 ); }  // optional
            output { sweep reactiveFilmSweep.csv; }
        }

    DIAGNOSTICS: delta, Ha, a, b, aMinusB, CI, J0, J_delta, consumed, E,
    E_defined, E_zeroBulk, gasSideFlux (= kG (CGb - mc CI)), gasSideResidual
    (= gasSideFlux - J0), closureResidual (= J0 - J_delta - consumed);
    with `continuity yes`: jump_small_{a,b,aMinusB} at Ha = 1e-3 and
    jump_large_{b} at Ha = 20 (relative, series/large form against direct).

    CSV (output.sweep): Cb, Ha, a, b, aMinusB, E_zeroBulk, J0, J_delta, CI,
    one row per (Cb, Ha), log-spaced Ha with D_A, kL, kG, mc, CGb held and
    k' = (Ha kL)^2 / D_A.
\*---------------------------------------------------------------------------*/

#pragma once

#include "PropertyOperation.H"

#include <map>
#include <string>
#include <vector>

namespace Choupo {

class ReactiveFilmBench : public PropertyOperation
{
public:
    const std::string& type() const override { return type_; }

    int run(const DictPtr& dict,
            const ThermoPackage& thermo,
            int verbosity) override;

    std::map<std::string, scalar> diagnostics() const override { return diag_; }

    std::vector<std::string> headline() const override
    {
        return { "Ha", "CI", "J0", "J_delta", "E" };
    }

private:
    inline static const std::string type_ = "reactiveFilm";
    std::map<std::string, scalar> diag_;
};

} // namespace Choupo
