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
Namespace
    Choupo::columnPublish

Description
    THE PUBLICATION OF THE SIMULTANEOUS MESH (C566 S16): everything solveSimultaneous does after
    the search is over -- the vapour each stage sends up, the profile, the products, the KPIs, the
    duties and their closures, the per-tray chemistry and the hydraulics pass -- moved out of the
    monolith.  The state the body reads reaches it through `In` (references; nothing is copied or
    changed), and the vapour is built once by `stageVapours`.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"
#include "core/Dictionary.H"
#include "thermo/ThermoPackage.H"
#include "unitOperations/distillation/ColumnInternal.H"
#include "unitOperations/distillation/ColumnSpec.H"
#include "unitOperations/distillation/ColumnResidual.H"
#include "unitOperations/distillation/ColumnDecanter.H"

#include <cstddef>
#include <functional>
#include <string>
#include <utility>
#include <vector>

namespace Choupo::columnPublish {

using namespace columnInternal;

//  The vapour each stage sends up.  `Keq` is the equilibrium K (what the key choice reads), `K`
//  the effective K = y / x, `y` the vapour itself (equilibrium with liquid I on a split stage;
//  Murphree-folded where E_MV differs from 1).  A component absent from a stage's liquid keeps its
//  equilibrium K and y there.
struct Vapours
{
    std::vector<sVector> Keq, K, y;
    bool                 allOk = true;     // every stage's incipient-vapour iteration converged
};

Vapours stageVapours(const ThermoPackage& thermo, const sVector& Pstage, const sVector& T,
                     const std::vector<sVector>& x, bool splitRan, const std::vector<char>& splitIn,
                     const columnResidual::SplitCtx& splitCtx, bool murphreeMesh,
                     const std::function<void(std::vector<sVector>&)>& applyMurphree);

//  The y of a vapour normalised to unit sum (what a product stream carries).
sVector normalisedY(const sVector& y);

//  What the publication reads of the solve (by reference; the solve owns it).
struct In
{
    const std::size_t& n;
    const std::size_t& N;
    const std::size_t& NF;
    const std::size_t& nDraws;
    const std::size_t& nRx;
    const sVector& Pstage;        // C765: the pressure per stage (size N; stage 1 the top)
    const scalar& R;
    const scalar& D;
    const scalar& Bf;
    const scalar& EmvMesh;
    const sVector& EmvStage;      // C734 S2: E_MV per stage (size N)
    const scalar& kaTmin;
    const scalar& kaTmax;
    const scalar& mCatPerStage;
    const scalar& bannerResid;
    const scalar& splitIsoMax;
    const scalar& splitLeverMax;
    const scalar& splitBetaMin;
    const scalar& splitBetaMax;
    const bool& murphreeMesh;
    const bool& partialCond;
    const bool& decant;
    const bool& fullMeshWord;
    const bool& reactive;
    const bool& kinetic;
    const bool& adsorption;
    const bool& kineticExpr;
    const bool& splitRan;
    const bool& bannerFull;
    const bool& evidenceFrozen;
    const int& bannerIters;
    const int& retryHistoryMark;
    const int& splitIters;
    const CondenserType& condenser;
    const KaForm& kaForm;
    const sVector& nu;
    const sVector& T;
    const sVector& xiFinal;
    const std::vector<sVector>& x;
    const std::vector<sVector>& zfeed;
    const std::vector<scalar>& V;
    const std::vector<scalar>& L;
    const std::vector<scalar>& Ffeed;
    const std::vector<scalar>& Udraw;
    const std::vector<scalar>& Wdraw;
    const std::vector<char>& splitIn;
    const columnResidual::SplitCtx& splitCtx;
    const std::vector<FeedRecord>& feedRecords;
    const std::vector<int>& extentOf;
    const std::vector<std::size_t>& rxStages;
    const std::vector<std::pair<std::string, CmoFeedQuality>>& feedQualityPublished;
    const columnDecanter::Spec& decSpec;
    const columnDecanter::Seed& decSeed;
    const ColumnEnthalpy& hs;
    const DictPtr& operDict;
    const std::function<void(std::vector<sVector>&)>& applyMurphree;
    const std::function<scalar(scalar)>& lnKaAt;
    const std::function<scalar(const sVector&, scalar, const sVector&)>& rateAt;
    const std::function<columnDecanter::Result(const sVector&, scalar, scalar)>& decanterReflux;
    bool   resConverged;
    int    resIterations;
    scalar resResidual;
    const std::string& murphreeJacobianRan;   // C603 S4: the Jacobian the Murphree Newton used, for the printed line
    bool   pressureProfile = false;           // C765 S1b: an `operation.pressureProfile {}` is declared (publishes P per stage)
    const columnStageExchange::Declarations* exchange = nullptr;   // C1016: the declared stage duties (nullptr = none)
    const std::vector<scalar>* refluxShare = nullptr;              // C587: the reflux shares (read by the stage envelopes)
};

}   // namespace Choupo::columnPublish
