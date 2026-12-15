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
#include <string>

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
    std::size_t hk = 1;                 // heavy key (the other component of a binary)
    bool pseudoBinary = false;          // n > 2: one E_MV per tray on the keys' pseudo-binary (C734 S4)
    bool entrainment = false;
    int  passes = 1;                    // C734 S5: liquid passes (each carries q/passes)
    std::string note;                   // C734 S5: the valve / two-pass lines of the report ("" = neither)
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
              const TrayHydraulics::Geometry& geo, scalar A_T,
              bool allowPseudoBinary = false);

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

//  ---- C734 S3: THE ONE TRAY VAPOUR (design 4.1) ----------------------------
//  The vapour the MESH rows used: y*_j (= K_j x_j) through the Murphree map
//  (`map`, null = no map), a component absent from a stage's liquid
//  (x <= 1e-12) keeping its equilibrium y.  The publication's fold, the
//  efficiency kernel and the flood approach all start from this vector.
std::vector<sVector> trayVapour(const std::vector<sVector>& yStar,
        const std::vector<sVector>& x,
        const std::function<void(std::vector<sVector>&)>* map);

//  The PROPERTY vapour: the row vapour clipped at zero and renormalised (the
//  total-reflux rule).  The rows are never clipped; this copy is what the
//  kernel, the flood approach and the published hydraulics read.  `neg`
//  (optional) counts the stages that had a negative entry and keeps the worst.
struct NegativeTrace
{
    int stages = 0;
    scalar worst = 0.0;
    std::size_t comp = 0, stage = 0;
};
std::vector<sVector> propertyVapour(const std::vector<sVector>& y, NegativeTrace* neg);

//  What one evaluation of the kernel on a profile returns: tray results
//  (index = stage; entries outside [jTop, N-1) untouched), Phi, sigma.
struct ProfilePass
{
    std::vector<TrayEfficiency::Result> eff;
    std::vector<scalar> Phi, sigma;
    NegativeTrace neg;
};

//  THE FULL-MESH ADAPTER: the kernel on the trays [jTop, N-1) of a profile
//  (T, x, leaving flows V, L, the row vapour yRows from `trayVapour`), the
//  flood approach on the same property vapour.  Stage jTop - 1 (a partial
//  condenser, V = 0) and the reboiler are not trays.
ProfilePass evaluateProfile(const Spec& spec, const ThermoPackage& thermo, scalar P,
        const std::vector<scalar>& T, const std::vector<sVector>& x,
        const std::vector<scalar>& V, const std::vector<scalar>& L,
        const std::vector<sVector>& yRows, std::size_t jTop,
        const TrayHydraulics::Geometry& geo,
        const BubbleFn& bubble, const EquilibriumFn& equilibriumVapour);

struct PassRecord
{
    int pass = 0;
    scalar dE = 0.0;                 // max_j |G_j - E_j| on this pass
    std::size_t jStar = 0;           // its tray (0-based stage)
    scalar ratio = -1.0;               // dE_k / dE_{k-1} (-1 on pass 1)
    bool relaxed = false;            // the E handed on was Wegstein's
    bool halfStep = false;           // the inner solve needed the half step
};

struct SettleResult
{
    int passes = 0;
    scalar dE = 1.0;
    bool converged = false;
    //  C734 S3 (the contracting policy only)
    std::vector<PassRecord> history;
    scalar ratio = -1.0;               // the last contraction ratio
    int relaxedFrom = 0;             // pass Wegstein engaged at (0 never)
    scalar qLo = 0.0, qHi = 0.0;     // q range taken once engaged
    int clampsMin = 0, clampsMax = 0;
    int halfSteps = 0;
};

//  C734 S3: the full MESH's policy for `settle` (design 2.2).  With it the
//  loop measures rho_k, stops on the contraction's a-posteriori bound
//  dE rho/(1 - rho) < tol, relaxes by Wegstein (qMin, qMax) only on a
//  measured trigger, refuses early on divergence, and re-solves through
//  `innerAt(E)` (true = converged) with one half-step retry.
struct SettlePolicy
{
    std::size_t jTop = 0;            // first tray the kernel evaluates
    scalar qMin = -5.0, qMax = 0.8;
    std::function<bool(const std::vector<scalar>& E)> innerAt;
    std::function<std::string(std::size_t j)> describeTray;   // the stage name and any kernel switch
    std::function<void(const PassRecord&)> onPass;            // printing (verbosity)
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

//  The contracting loop of the full MESH (C734 S3): the profile handed in is
//  already solved at E (pass 1, E = 1 on the trays).  On return E is the
//  efficiency the last profile was solved at and `eff` the kernel on that
//  profile; r.dE is the fixed-point residual max_j |f(u)_j - E_j|.  Throws
//  by name on divergence, an unsolved pass, or a kernel refusal on a pass
//  (worded as not a verdict on the column).
SettleResult settle(std::size_t N, std::vector<scalar>& E,
        std::vector<TrayEfficiency::Result>& eff, scalar tol, int maxPasses,
        const std::function<std::vector<scalar>()>& phi,
        const std::function<TrayEfficiency::Result(std::size_t, scalar)>& tray,
        const SettlePolicy& policy);

}   // namespace columnTrayEfficiency
}   // namespace Choupo

#endif
