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

//  ColumnSpec.H -- what a column's dictionary DECLARES, read once (C566 S4a).
//  Reading only: no physics.  `readColumnSpec` is the head of the simultaneous
//  solve's lookups (operation keys, condenser, specification pair, feeds, side
//  draws) moved verbatim, and `readColumnReaction` the `reaction {}` block; each
//  is called at the point of the orchestrator where its text used to stand, so
//  every print and refusal keeps its place in the output.  Namespace
//  Choupo::columnInternal.

#ifndef ColumnSpec_H
#define ColumnSpec_H

#include "unitOperations/distillation/ColumnInternal.H"
#include "unitOperations/distillation/ColumnStageExchange.H"

#include <functional>
#include <memory>
#include <optional>

namespace Choupo
{
namespace columnInternal
{

//  One feed of the column as declared (stream or inline), with its resolved state.
struct FeedRecord
{
    std::size_t j = 0;
    scalar F = 0.0, q = 1.0, T = 0.0;
    scalar P = 0.0;                        // the STREAM's pressure (C235); 0 = the column's
    sVector z;
    std::optional<FeedThermalState> state; // its resolution, when it is a stream
    std::string           name = "the feed";
    std::optional<scalar> qDeclared;       // operation.feeds.quality, cross-checked
    //  C587 S-B3a1: `stages ( { stage <s>; share <phi>; } ... )` -- the ONE physical feed
    //  spread over stages (0-based stage, share); empty = the whole feed on `j`.  The record
    //  stays one record (its KPIs are published once); only the per-stage sums split it.
    std::vector<std::pair<std::size_t, scalar>> split;
};

enum class KaForm { vantHoff, records, formula };

//  C715 R1a: where a PACKED-bed reaction acts (`locus` on the reaction record).  `none` = the
//  column's reaction (catalyst mass per reactive stage), which declares no locus.
//  `liquid` (C677 S1): a homogeneous law, in the film in closed form AND in the bulk; `bulk` is the
//  liquid with an inert film.
enum class ReactionLocus { none, bulk, catalyst, film, liquid };

//  The `reaction {}` block (reactive columns only; `reactive` false = all defaults).
struct ColumnReaction
{
    bool    reactive = false;
    sVector nu;
    std::vector<std::size_t> rxStages;
    scalar  Ka298 = 1.0, dHrxn = 0.0;      // K_a(T) = Ka298 exp(-dHrxn/R (1/T - 1/298.15))
    KaForm  kaForm = KaForm::vantHoff;
    std::shared_ptr<Formula> lnKaFormula;  // `equilibrium { lnKa "..."; }`
    scalar  kaTmin = 0.0, kaTmax = 0.0;    // its declared validity (0 = none)
    bool    kinetic = false, adsorption = false;
    bool    kineticExpr = false;
    std::unique_ptr<ReactionRate> exprLaw;
    scalar  kfA = 0.0, kfEa = 0.0, krA = 0.0, krEa = 0.0, mCatPerStage = 0.0;
    sVector Kads;                          // adsorption equilibrium constants
    sVector order;                         // FORWARD order (kinetic mode only)
    ReactionLocus locus = ReactionLocus::none;   // packed reader only
    scalar  bedCatalystMass = 0.0;               // kg, bed-level `catalyst { mass }` (locus catalyst)
};

struct ColumnSpec
{
    DictPtr operDict;
    bool    fullMeshWord = false;
    scalar  EmvMesh = 1.0;
    //  C734 S2: the Murphree efficiency PER STAGE (size N, every entry EmvMesh as declared);
    //  the residual's map, the chain-rule Jacobian and the publication read it.  Written only
    //  between Newtons (the coloured probes read it concurrently), never during one.
    sVector EmvStage;
    //  C765 S1a: the pressure PER STAGE [Pa] (size N; stage 1 the top, stage N the reboiler).
    //  Every entry ASSIGNED the same double P until a `pressureProfile` is read (S1b); the
    //  stage rows, the K values, the stability tests and the published states read it.
    //  Written only between Newtons, as EmvStage.
    sVector Pstage;
    bool    hasPressureProfile = false;   // C765 S1b: an `operation.pressureProfile {}` was read
    bool    murphreeMesh = false;
    bool    multiFeed = false;
    DictPtr feedDict, compDict;            // null for a multi-feed column
    scalar  P = 0.0;
    std::size_t N = 0;
    bool    hasR = false, hasD = false, hasBr = false, hasBu = false, specBoil = false;
    CondenserType condenser = CondenserType::total;
    bool    decant = false;
    columnDecanter::Spec decSpec;
    bool    partialCond = false, murphreeTopIsDevice = false;
    bool    twoLiq = false;
    //  C603 S1: `operation.refluxTemperature` on the full MESH (total condenser, one liquid, no
    //  decanter, no reflux shares): the reflux enters stage 1's energy row at Treflux [K].
    bool    hasRefluxT = false;
    scalar  Treflux = 0.0;
    scalar  R = 0.0, D = 0.0, Bspec = 0.0, boilup = 0.0;   // the declared start of R and D
    std::vector<scalar>  Ffeed, feedLiq, feedTmol, Udraw, Wdraw;
    std::vector<sVector> feedComp;
    std::vector<FeedRecord> feedRecords;
    scalar  Tf = 0.0;
    std::size_t NF = 0;
    sVector z;
    std::size_t nDraws = 0;
    //  C587 S-B3a1: `operation.refluxReturn ( { stage <k>; share <c>; } ... )`, 0-based, size N
    //  (c_{N-1} = 0, sum 1); empty = the reflux returns to stage 1 (today).
    std::vector<scalar> refluxShare;
    bool    feedSplit = false;             // some feed declares `stages (...)`
    columnStageExchange::Declarations exchange;   // C1016: `operation.stageHeat` (empty unless declared)
    ColumnReaction rx;                     // filled by readColumnReaction
};

//  decOwn: the unit's companion("condenser"); readDecanterFn: the unit's readDecanter
//  on (operDict, name, thermo); decanterR: the unit's decanterR_.
ColumnSpec readColumnSpec(const DictPtr& dict, const ThermoPackage& thermo, int verbosity,
                          const UnitOperation::Companion* decOwn,
                          const std::function<columnDecanter::Spec()>& readDecanterFn,
                          scalar decanterR);

ColumnReaction readColumnReaction(const DictPtr& dict, const ThermoPackage& thermo,
                                  bool fullMeshWord);

//  C715 R1a: the PACKED-bed entry, sharing the column's parse.  `locus liquid | bulk | catalyst;`
//  on the reaction record (required, one per record); a bulk or film law declares `basis
//  reactorVolume` (r in kmol/(m3 s)); a catalyst-locus law declares `basis catalystMass` and the
//  BED carries `catalyst { mass <kg>; }` (a sibling of `reaction` in `dict`).  No reactiveStages,
//  no `kinetics.catalystMass`; Ka and a rate for one transformation are refused.
ColumnReaction readPackedReaction(const DictPtr& dict, const ThermoPackage& thermo,
                                  const std::string& who);

//  C566 S4b: the refusals that depend on nothing but the declared dictionary and the
//  reaction block (the Newton word, the seed word, the step caps, the Jacobian word,
//  the pseudoTransient block, two liquids with a reaction).  Called right after
//  readColumnReaction, so a refused column says so before any work is printed.
//  C765 S1b: the refusals of a declared `operation.pressureProfile {}` that depend on the MODEL
//  and on the blocks beside it (what the grammar alone cannot see).  A block a solver would not
//  read is refused by name, never ignored.  Called at dispatch, before any solver reads the dict.
void refusePressureProfile(const DictPtr& dict, const std::string& method);

//  C765: the pressure of every stage from `operation.P` and the declared `pressureProfile {}`
//  (absent: every entry the SAME double P).  `partialCond` moves the first tray to stage 2.
sVector readPressureProfile(const DictPtr& dict, const DictPtr& operDict, std::size_t N,
                            bool partialCond, scalar P, bool& hasPressureProfile);

void refuseDeclaredColumnKeys(const DictPtr& dict, const ThermoPackage& thermo,
                              const ColumnSpec& spec);

}   // namespace columnInternal
}   // namespace Choupo

#endif
