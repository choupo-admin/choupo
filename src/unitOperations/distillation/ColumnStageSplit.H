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

/*---------------------------------------------------------------------------*\
  ColumnStageSplit -- the liquid-split kernel of a column stage (C538 P2).

  A stage whose liquid sits inside a miscibility gap carries TWO liquids.  The
  kernel states that stage with EXPLICIT unknowns (never nested, never solved
  inside the residual): beside the stage's overall liquid x (n-1 free, the
  balances' own unknowns) and T it carries

        xII_0 .. xII_{n-2}  (xII_{n-1} = 1 - sum)   and   beta        (n unknowns)

  and the stage's n split rows are the equal-activity law

        ln(gamma^I x^I)_i - ln(gamma^II x^II)_i = 0         i = 0 .. n-1

  with the first liquid taken from the lever rule, written as an identity
  (the lever residual is zero by construction):

        x^I = (x - beta x^II) / (1 - beta),     x = (1-beta) x^I + beta x^II.

  Liquid I is the one of LOWER MEAN MOLAR MASS (sum x_i M_i; the aqueous
  layer of a water-organic pair): a label taken from the liquids themselves,
  so the answer depends neither on the order an iteration visits them nor on
  the order the case lists its components.  The
  vapour of a split stage leaves in equilibrium with liquid I (the equal-
  activity law makes it the same vapour from either liquid); the stage's
  effective K, K_eff,i = y_i / x_i with y_i = K_i(x^I) x^I_i, lets every
  balance written as `K x` price it with no further change.

  WHICH LIQUID IS EXPLICIT is the caller's choice, stage by stage: `splitRows`
  takes "the explicit liquid and its lever fraction" and returns the other
  from the lever rule, whatever their labels.  The lever rule divides by the
  fraction of the liquid it DERIVES, so the column makes the MINORITY liquid
  of each stage the explicit one (C566: with 0.7 % of liquid I on a tray and
  liquid II explicit, the trace liquid was a difference amplified 146 times
  and the Newton stalled on refused trials).  A polished split is started at
  its polished lever fraction, never at `betaOfPair` (a guard for raw seed
  pairs, held inside (0.02, 0.98)).

  Every stage of a column that carries `liquidPhases two;` is PADDED to the
  same block (n + n unknowns) so the block-tridiagonal structure stays
  uniform.  A stage that does not split carries IDENTITY rows
        xII_i - x_i = 0 (i < n-1),   beta = 0
  and is priced as one liquid.  Entering or leaving the set is a row swap.

  The seed of a split is the liquid-liquid flash's own answer (Michelsen
  tangent-plane trial, Gibbs minimisation, equal-activity polish: ONE home,
  IsothermalFlash / llSplit), never a guessed beta; `polish` then solves the
  n explicit rows by Newton at fixed (x, T).

  DYNAMICS-READY (decided with Vitor, 2026-11-29): `implicitStageStep` takes
  the holdup M [kmol] and the time step dt [s] FROM THE CALLER.  The same
  function serves a steady solve with fictitious holdups and local steps and
  a dynamic column with hydraulic holdups and a global step: nothing inside
  invents them.  The rows it solves are an implicit-Euler step of one stage,

      M (x_i - xOld_i)/dt + L x_i + V y_i - Lin xin_i - Vin yin_i - F z_i = 0

  plus the stage's sum-y row and its split (or identity) rows.

  The thermodynamics enter through two callbacks, so the kernel is built and
  tested against the solver alone (test/column_stage_split_check.cpp).
\*---------------------------------------------------------------------------*/

#pragma once

#include <functional>
#include <string>

#include "core/Types.H"

namespace Choupo::columnStageSplit {

struct LiquidModel
{
    //  gamma_i(T, x) of ONE liquid of the package.
    std::function<sVector(scalar T, const sVector& x)> gamma;
    //  vapour-liquid K_i at stage j's own pressure for a liquid x (at its own vapour).
    //  C765: the stage is named, no default, so every caller says which pressure it means.
    std::function<sVector(std::size_t j, scalar T, const sVector& x)> K;
};

//  What a split stage holds: both liquids and the lever fraction of II.
struct Split
{
    sVector xI, xII;
    scalar  beta = 0.0;
};

//  The n split rows of a stage in the augmented unknown layout.  `xII` has n
//  entries (the last is 1 - sum of the others, set by the caller's unpack).
//  Fills `xI` (lever rule).  Throws InfeasibleTrial when beta is outside
//  (0, 1) or a liquid has a component <= 0 (the line search then shortens).
sVector splitRows(const LiquidModel& m, scalar T, const sVector& x,
                  const sVector& xII, scalar beta, sVector& xI);

//  The identity rows of a stage that is NOT split (one liquid).
sVector identityRows(const sVector& x, const sVector& xII, scalar beta);

//  Newton polish of the n explicit unknowns (xII, beta) at fixed (x, T),
//  from a seed pair.  `ok` only when max|row| <= tol, 0 < beta < 1 and the
//  two liquids differ.
struct Polished
{
    bool        ok         = false;
    int         iterations = 0;
    scalar      residual   = 0.0;
    Split       s;
    std::string reason;
};
Polished polish(const LiquidModel& m, scalar T, const sVector& x, const Split& seed,
                scalar tol = 1.0e-12, int maxIter = 40);

//  Lever fraction of II implied by a seed pair (a seed is a pair, never a guessed beta).
scalar betaOfPair(const sVector& x, const sVector& xI, const sVector& xII);

//  Labels a pair so that I is the liquid of lower mean molar mass, MW the
//  components' molar masses in list order (beta is the lever fraction of
//  whichever liquid is II after the swap).  Independent of the component order.
Split label(const sVector& xA, const sVector& xB, scalar betaB, const sVector& MW);

//  ---- the implicit stage step (holdup and dt from the caller) -------------
struct StepIn
{
    scalar  M  = 1.0;          // liquid holdup [kmol]
    scalar  dt = 1.0;          // time step [s]; <= 0: steady (no accumulation)
    sVector xOld;              // overall liquid of the previous step
    scalar  L = 0.0, V = 0.0;  // flows leaving the stage [kmol/s]
    scalar  Lin = 0.0, Vin = 0.0, F = 0.0;
    sVector xin, yin, z;       // compositions entering
    bool    split = false;     // two liquids on this stage
    std::size_t stage = 0;     // C765: the stage index handed to LiquidModel::K
};
struct StepOut
{
    bool    converged = false;
    int     iterations = 0;
    scalar  residual = 0.0;
    scalar  T = 0.0;
    sVector x, y;
    Split   s;                 // meaningful when split
};
StepOut implicitStageStep(const LiquidModel& m, const StepIn& in, scalar Tguess,
                          const Split* splitSeed = nullptr);

}
