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
    Choupo::DistillationColumn

Description
    Multicomponent distillation column; default `model WangHenke;` (CMO, no
    stage energy balance, a Murphree efficiency only where declared), also
    simultaneous, fullMESH, totalReflux and rateBased (RateBasedSegment.H).

    Stage numbering (1-based from top).  `nStages` counts the EQUILIBRIUM
    stages, and the condenser TYPE (`operation { condenser { type
    total|partial; } }`, default total, announced) says whether the
    condenser is one of them:
        total    stage 1 = top tray; the total condenser above it is NOT an
                 equilibrium stage and is NOT counted.  Reflux and distillate
                 leave it as one liquid of the vapour's composition,
                 x_D,i = y_1,i = K_{1,i}·x_{1,i}, at the bubble point of x_D.
        partial  stage 1 = the condenser, an equilibrium stage; the reflux is
                 its liquid x_1 and the distillate its vapour y_1 at T_1.
        stage NF = feed stage (feed enters here)
        stage N  = partial reboiler (equilibrium stage)
    Both types write the same material equations (the tray-1 balance with
    the reflux at x_D reduces to the partial condenser's row), and Σ x_D = 1
    is enforced by the bubble point at stage 1.  A source that counts a TOTAL
    condenser as its "stage 1" describes nStages - 1 equilibrium stages here.

    The distillate leaves a total condenser at its own BUBBLE point (since
    2026-09-12, `makeDistillate`), not at T_1, which is its dew point.

    Inputs (per stage are NOT user-specified; the user gives the column
    skeleton):
        nStages, feedStage,  R = L/D,  D (distillate flow [kmol/h]),
        q (feed quality, default 1 = saturated liquid).

    Algorithm:
        1. The starting interior.  The case may DECLARE it as the
           `stageProfile` block of `0/internalStates/<SECTOR>/<unit>` -- the
           same file `converged/` writes -- and then the iteration starts
           from that profile; a
           declared profile that does not satisfy the balances is a SEED, not
           an answer.  With none declared the unit seeds itself (T linear
           between guesses, feed composition on every stage) and SAYS so.
           Both routes are announced; neither is silent.
        2. Outer loop:
           a. K_j = K(T_j, x_j) per stage from ThermoPackage.
           b. For each component, solve a tridiagonal system in stage
              index for x_{j,i} (Thomas algorithm).
           c. Normalise Σ_i x_{j,i} = 1 at every stage.
           d. Update T_j by bubble-point  Σ K(T_j,x_j) x_{j,i} = 1
              (1-D Newton).
           e. Stop when the state the next pass would start from -- the one
              the report publishes -- closes every stage's component balance
              and the column's balance over its ports to 1e-9 of the feed,
              every bubble point to 1e-9, and the step max|Δx| is under the
              declared compositionTol; otherwise iterate (up to
              maxOuterIter).  Successive substitution converges linearly, so
              the step alone is not a balance (DEV.md §5 A7 item (5)).

    Outputs:
        Distillate: F = D,  z = x_D,  total: liquid at its bubble point;
                                      partial: vapour at T_1
        Bottoms   : F = B,  z = x_N,  T = T_N
\*---------------------------------------------------------------------------*/

#pragma once

#include "solver/StabilityTest.H"
#include "core/Dictionary.H"
#include "thermo/ThermoPackage.H"
#include "unitOperations/UnitOperation.H"
#include "PackingRecord.H"
#include "TrayHydraulics.H"
#include "ColumnDecanter.H"

#include <map>
#include <memory>
#include <string>
#include <vector>

namespace Choupo {

namespace columnPublish { struct In; }

class DistillationColumn : public UnitOperation
{
public:
    DistillationColumn() = default;

    const std::string& type() const override { return type_; }

    int solve(const DictPtr& dict,
              const ThermoPackage& thermo,
              int verbosity) override;

    //  What it accepts (C188 item 5, slice D): declared, no refusal beyond its own.
    UnitAcceptance acceptance() const override;

    std::vector<ProcessStream> producedStreams() const override
    {
        return produced_;
    }

    std::shared_ptr<const analytic::ChainView> chainView() const override
    {
        return chainView_;
    }

    std::map<std::string, scalar> kpis() const override
    {
        return kpis_;
    }

    //  THE HEADLINE (C736 S1a): the two key purities as the products' own
    //  stream keys, then the duties the model path published.  A path that
    //  publishes no key pair (three components, no `lightKey`) or no duty
    //  (CMO) leaves those items out.
    std::vector<HeadlinePointer> headline() const override;

    std::map<std::string, std::string> kpiUnits() const override
    {
        std::map<std::string, std::string> u{ {"Q_reboiler_kW", "kW"}, {"Q_condenser_kW", "kW"},
                 {"Q_reboiler_ownEnvelope_kW", "kW"}, {"Q_refluxHeater_kW", "kW"} };
        for (const auto& p : parts_.parts)                  // C1016: the duties the case named
            if (!p.tempKpi.empty()) { u[p.dutyKpi] = "kW";  u[p.tempKpi] = "K"; }
        return u;
    }

    std::vector<ClosureVariable> closureVariables() const override { return closures_; }

    std::optional<UnitProfile> profile() const override
    {
        if (profile_.columns.empty()) return std::nullopt;
        return profile_;
    }

    //  The column's parts (C589): the graph for its condenser variant,
    //  and the internal streams of the top where the model path publishes
    //  them (the fullMESH / simultaneous site first).  Empty until solved.
    std::optional<ColumnParts> columnParts() const override
    {
        if (parts_.parts.empty()) return std::nullopt;
        return parts_;
    }

    //  THE COLUMN IS THE FIRST UNIT TO READ ITS OWN INTERIOR BACK.
    //
    //  Its stage profile is exactly what a `stageProfile` file carries -- the
    //  same `UnitProfile` object this class publishes -- so a case may declare
    //  a `stageProfile` block in `0/internalStates/<SECTOR>/<unit>` and the
    //  column starts the iteration from it instead of from the linear guess
    //  it invents in code below.
    //  Declaring the kind is what makes the file legal: the flowsheet refuses
    //  any interior no unit reads.
    std::vector<std::string> readsInteriorKinds() const override
    { return { "stageProfile" }; }

    //  The overhead decanter may split on its own property variant
    //  (`condenser { type decanter; thermo <variant>; }`, ColumnDecanter.H).
    bool acceptsCompanion(const std::string& block) const override { return block == "condenser"; }

private:
    //  The overhead decanter's specification (ColumnDecanter.H), with the package of its
    //  own variant when the case declared one: the one reading for every site.
    columnDecanter::Spec readDecanter(const DictPtr& operDict, const std::string& unit,
                                      const ThermoPackage& thermo) const;

    //  The model dispatch; `solve` wraps it with the stage-liquid stability test (C538 A).
    int solveModel(const DictPtr& dict, const ThermoPackage& thermo, int verbosity);

    //  The Wang-Henke bubble-point sweep, the single-feed body of `solveModel`
    //  (ColumnWangHenke.cpp; C566 S3 moved it verbatim).
    int solveWangHenke(const DictPtr& dict, const ThermoPackage& thermo, int verbosity);

    //  Seed T and x from the case's DECLARED interior, if it declared one.
    //
    //  Returns true when the declaration was used.  A declaration that does
    //  not match this column REFUSES by name -- wrong stage count, a component
    //  the case does not carry, a missing column, a non-finite value -- because
    //  a seed silently ignored is exactly the silent crutch this feature
    //  exists to remove.  What it does NOT check is whether the profile is an
    //  ANSWER: a declared profile that violates the balances is a SEED, and
    //  the iteration moves off it.
    bool seedFromDeclaredInterior(std::size_t          N,
                                  const ThermoPackage& thermo,
                                  sVector&             T,
                                  std::vector<sVector>& x,
                                  int                  verbosity,
                                  const char*          methodName,
                                  const char*          unitSeedWording = nullptr) const;
    //  `unitSeedWording` replaces the log's description of the unit's own
    //  seed when it is not the linear ramp (the `seed thermodynamic;` key,
    //  C184 slice 2); null keeps the line every column has always printed.


    // Rigorous simultaneous-correction (MESH Newton) method --- selected
    // by `method simultaneous;` in the operation block.  Solves all the
    // stage equations at once by Newton (handles azeotropes, where the
    // sequential bubble-point Wang-Henke is unstable).  The default
    // method stays Wang-Henke, so existing cases are untouched.
    int solveSimultaneous(const DictPtr& dict,
                          const ThermoPackage& thermo,
                          int verbosity);

    //  C566 S16: the publication half of solveSimultaneous (ColumnPublish.cpp).
    int publishSimultaneous(const DictPtr& dict, const ThermoPackage& thermo,
                            int verbosity, const columnPublish::In& in);

    //  A DISTILLATE SPECIFIED BY RECOVERY RATHER THAN BY RATE.
    //
    //  `distillateRate` is a NUMBER, and a number is the wrong specification
    //  the moment a column sits inside a recycle: the acetone plant's C1 is
    //  fed less acetone on every turn of the loop (its C2 overhead is capped
    //  by an azeotrope and returns a wetter recycle), so a rate that was
    //  feasible on the first pass is infeasible on the third and the flowsheet
    //  stops converging on an arithmetic impossibility rather than on physics.
    //
    //  `distillateRecovery { component <name>; fraction <f>; }` says instead
    //  "send this fraction of the named component's FEED overhead", which is
    //  what the design actually means and what survives a changing feed.
    //
    //  It is an OUTER SECANT on the rate around the inner solve -- announced
    //  iteration by iteration at verbosity >= 2, never silent, because it is
    //  a solver aid and the numerical-honesty doctrine makes those the
    //  student's to see.  Deliberately NOT folded into the MESH Jacobian: one
    //  more equation there would change the residual every existing column
    //  golden is recorded against, for a specification most cases do not use.
    int solveForRecovery(const DictPtr& dict,
                         const ThermoPackage& thermo,
                         int verbosity);

    //  TOTAL REFLUX (`model totalReflux;`, DEV.md 4c C329): no feed, no
    //  products; closed by the boil-up and the reboiler liquid, solved by a
    //  march up the column with every stage energy balance solved.  The
    //  tray efficiency is declared or COMPUTED from the internals
    //  (`efficiency { model AIChE; }`, TrayEfficiency.H).  See the .cpp.
    int solveTotalReflux(const DictPtr& dict,
                         const ThermoPackage& thermo,
                         int verbosity);

    //  The same physical mode over a PACKED bed (`packing { model
    //  RochaBravoFair; ... }`): the composition is integrated up the bed,
    //  dy/dz = (y*(x = y) - y)/H_OG, with the pressure falling by the bed's
    //  own pressure drop (PackingRBF.H).
    int solveTotalRefluxPacked(const DictPtr& dict,
                               const ThermoPackage& thermo,
                               int verbosity);

    //  THE RATE-BASED PACKED BED (`model rateBased;`, DEV.md 4c C329 part 2,
    //  slice B1; a feed and two products, C677 D1): a binary packed bed as
    //  non-equilibrium segments -- two films, interface equilibrium, fluxes, the interface
    //  energy balance -- solved block-tridiagonal.  Defined in
    //  RateBasedSegment.cpp; the model is RateBasedSegment.H.
    int solveRateBased(const DictPtr& dict,
                       const ThermoPackage& thermo,
                       int verbosity);

    // The two packed routes, through a packing RECORD when `packing {}` names
    // one (C398 slice (e), PackingRecord.H); otherwise exactly
    // solveTotalReflux / solveRateBased on the case's own dictionary.
    int solvePackedReadingRecord(const DictPtr& dict,
                                 const ThermoPackage& thermo,
                                 int verbosity,
                                 bool rateBased);

    // Sieve-tray hydraulics: an optional RATING pass over the converged
    // profile.  A column that floods separates nothing, and the MESH
    // equations never notice.  Absent an `operation { hydraulics {} }`
    // block this does nothing at all.
    void hydraulicsPass(const DictPtr&              operDict,
                        const std::string&          unitName,
                        const ThermoPackage&        thermo,
                        scalar                      P,
                        const std::vector<scalar>&  T,
                        const std::vector<sVector>& x,
                        const std::vector<sVector>& y,
                        const std::vector<scalar>&  V,
                        const std::vector<scalar>&  L,
                        std::size_t                 feedStage,
                        int                         verbosity,
                        const TrayHydraulics::TwoLiquids* split = nullptr);

    inline static const std::string type_ = "distillationColumn";
    //  NO WARM START LIVES HERE, and the attempt is recorded rather than
    //  deleted, because the reason generalises to every unit operation.
    //
    //  The recovery secant is expensive inside a recycle -- each evaluation is
    //  a full MESH solve, multiplied by the recycle's Jacobian and its own
    //  iterations -- so a `scalar lastAcceptedD_` member was added to carry
    //  the accepted rate between passes.  It never carried anything.
    //  `Flowsheet::runUnit` calls `UnitOperation::New(type)` on EVERY
    //  evaluation, so the object that stores the aid is destroyed before the
    //  next pass could read it.
    //
    //  A UNIT OPERATION IS STATELESS BETWEEN PASSES BY CONSTRUCTION.  Any
    //  convergence aid that must survive a pass belongs where the state lives
    //  -- the case's dicts or the flowsheet -- and not on the unit.  Worth
    //  knowing before writing the next one: the member compiles, runs, and
    //  silently does nothing.
    //
    //  The warm start that DOES exist (C545) follows that rule: the flowsheet
    //  holds each unit's converged profile of the previous recycle pass and
    //  hands it over before solve (UnitOperation::previousPassProfile); the
    //  simultaneous MESH starts from it, announced (solveSimultaneous).
    std::vector<ProcessStream>     produced_;
    std::shared_ptr<const analytic::ChainView> chainView_;   // S-C1, kept after solve
    std::map<std::string, scalar>  kpis_;
    std::pair<std::string, std::string> keyNames_;   // (light, heavy) key, set where x_D_LK is published
    //  Subcooled reflux (`refluxTemperature`): internal/external reflux - 1,
    //  carried between the passes of `solve` that settle it.
    scalar                         subcoolPhi_  = 0.0;
    //  Decanter (C538 B4): R is a RESULT; the outer iteration in `solve` carries it.
    scalar                         decanterR_    = 1.0;
    scalar                         decanterRnew_ = 0.0;
    bool                           decanterOneLiquid_ = false;
    int                            subcoolPass_ = 0;
    //  The converged Wang-Henke interior of the previous subcooled-reflux pass:
    //  the next pass starts from it (phi moves by well under 1 %), instead of
    //  from the linear seed again.  Cleared when the passes settle.
    sVector                        subcoolWarmT_;
    std::vector<sVector>           subcoolWarmX_;
    UnitProfile                    profile_;
    //  The phase policy's last verdict per stage on the state it ACCEPTED (liquidPhases two; C566
    //  S12): the published stage-stability verdict.  Empty when no policy accepted this solve.
    std::vector<solver::StabilityResult> phaseVerdict_;
    //  C765: the pressure per stage the rigorous body solved at (empty on the other paths, which
    //  carry one P); the post-solve stability check reads it.
    sVector stagePressure_;
    ColumnParts                    parts_;       // C589; reset at the head of solve()
    //  THE REBOILER IS THE REMAINDER OF THE FIRST LAW (DEV.md 4c C174):
    //  `Q_reboiler_kW = dH - Q_condenser`, so the column's closure verifies
    //  only the SUM of the two duties.  The record carries the reboiler's
    //  OWN envelope beside it -- see `reboilerClosure` in the .cpp.
    std::vector<ClosureVariable>   closures_;
};

} // namespace Choupo
