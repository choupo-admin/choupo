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
\*---------------------------------------------------------------------------*/

//  C734 S1: the ONE home of the computed tray efficiency's inputs and loop.
//  Moved VERBATIM out of ColumnTotalReflux.cpp (no behaviour change); the
//  full MESH (C734 S3) calls the same functions.

#ifndef ColumnTrayEfficiency_H
#define ColumnTrayEfficiency_H

#include "unitOperations/distillation/ColumnInternal.H"
#include <functional>

namespace Choupo
{
namespace columnTrayEfficiency
{
using namespace columnInternal;

//  What a case's `efficiency { }` block declares, with the tower geometry it
//  needs.  `computed` is false when the case declares (or defaults)
//  `murphreeEfficiency`, in which case `Edecl` is the tray value.
struct Spec
{
    bool computed = false;
    scalar Edecl = 1.0;
    std::size_t lk = 0;                 // light key
    bool entrainment = false;
    TrayEfficiency::Geometry tg;
    TrayEfficiency::Model model = TrayEfficiency::Model::AIChE;
    std::string modelName = "AIChE";

    //  The hydraulics pass (flood approach) is needed by the kernel.
    bool needsFloodApproach() const
    {
        return entrainment || model == TrayEfficiency::Model::ChanFair;
    }
};

//  Read and validate the efficiency declaration of a column dictionary.
//  `operDict` is the column's operating dictionary, `geo`/`hasHyd`/`A_T` its
//  `hydraulics {}` geometry (A_T the tower cross-section).  Throws, by name,
//  on a contradictory or incomplete declaration.
Spec readSpec(const DictPtr& operDict, const ThermoPackage& thermo,
              const std::string& unit, std::size_t n, bool hasHyd,
              const TrayHydraulics::Geometry& geo, scalar A_T);

//  The two thermodynamic closures the kernel needs from its caller:
//  the bubble temperature of a liquid and its equilibrium vapour.
using BubbleFn      = std::function<scalar(const sVector& xl, scalar Tguess)>;
using EquilibriumFn = std::function<sVector(const sVector& xl, scalar Tl)>;

//  The kernel's inputs on tray j of a converged profile, and its result.
//  `sigma` receives the surface tension the efficiency took (C398 A4).
TrayEfficiency::Result evaluateTray(const Spec& spec, const ThermoPackage& thermo,
        scalar P, scalar Tj, const sVector& xj, const sVector& yj, scalar Vj,
        scalar Lj, scalar Phi, const BubbleFn& bubble,
        const EquilibriumFn& equilibriumVapour, scalar& sigma);

//  The flood approach of every tray on the profile (index = tray, -1 where
//  not needed); the reboiler's V is zeroed for the hydraulics.
std::vector<scalar> floodApproach(const Spec& spec, const ThermoPackage& thermo,
        scalar P, const std::vector<scalar>& T, const std::vector<sVector>& x,
        const std::vector<sVector>& y, const std::vector<scalar>& V,
        const std::vector<scalar>& L, const TrayHydraulics::Geometry& geo);

struct SettleResult
{
    int passes = 0;
    scalar dE = 1.0;
    bool converged = false;
};

//  The outer loop: on each pass, `phi()` gives the flood approaches,
//  `tray(j, Phi_j)` the kernel's result for tray j (j = 0..N-2; the reboiler
//  keeps E = 1), E is overwritten by plain substitution and `inner()` re-solves
//  the profile.  Stops when max_j |E_new - E_old| < tol, at most `maxPasses`.
//  Total reflux: tol 1e-10, 100 passes.
SettleResult settle(std::size_t N, std::vector<scalar>& E,
        std::vector<TrayEfficiency::Result>& eff, scalar tol, int maxPasses,
        const std::function<std::vector<scalar>()>& phi,
        const std::function<TrayEfficiency::Result(std::size_t, scalar)>& tray,
        const std::function<void()>& inner);

}   // namespace columnTrayEfficiency
}   // namespace Choupo

#endif
