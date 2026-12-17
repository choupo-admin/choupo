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

//  ColumnInternal.H -- what the column's source files share (C566 S3).  Not an
//  installed API: the declarations of every helper that more than one file
//  calls, and the small types they trade in.  Bodies stay in the file named
//  beside each group; the move is VERBATIM.  Namespace: Choupo::columnInternal.

#ifndef ColumnInternal_H
#define ColumnInternal_H

#include "core/InfeasibleTrial.H"
#include "unitOperations/distillation/ColumnWork.H"
#include "thermo/PropertyDomainError.H"
#include "core/PropertySourceLog.H"
#include "thermo/LiquidPropertyDoor.H"
#include "core/Formula.H"
#include "core/Advisory.H"
#include "core/RegistryRefusal.H"
#include "unitOperations/flash/StreamEquilibrium.H"   // the ONE resolve-and-price home
#include "unitOperations/flash/IncipientPhase.H"      // the ONE incipient-vapour iteration
#include "thermo/equationOfState/EquationOfState.H"  // isIdeal(): does phi depend on y?
#include "unitOperations/saturation/BubblePoint.H"
#include "unitOperations/saturation/DewPoint.H"
#include "DistillationColumn.H"
#include "TrayHydraulics.H"
#include "TrayEfficiency.H"
#include "PackingRBF.H"
#include "PackingDelft.H"
#include "core/Constants.H"
#include "ColumnTypedProperties.H"
#include "ColumnDiagnosis.H"
#include "solver/NewtonRaphson.H"
#include "thermo/electrolyte/ReactiveVLE.H"
#include "solver/NewtonND.H"
#include "solver/BlockTridiagonal.H"
#include "solver/PseudoTransient.H"
#include "unitOperations/distillation/ColumnStageSplit.H"
#include "unitOperations/distillation/ColumnLiquidStability.H"
#include "thermo/phase/Phase.H"
#include "thermo/phase/LiquidPhase.H"
#include "solver/StabilityTest.H"
#include "unitOperations/flash/IsothermalFlash.H"
#include "thermo/SaturationCurves.H"
#include "thermo/reaction/ReactionRate.H"
#include "thermo/reaction/Reaction.H"   // Reaction::forwardOrder -- the ONE home of the forward order
#include "unitOperations/reactor/ReactionHeat.H"
#include <numeric>
#include <algorithm>
#include <atomic>
#include <functional>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <memory>
#include <mutex>
#include <limits>
#include <map>
#include <optional>
#include <set>
#include <sstream>
#include <stdexcept>
#include <vector>
#include "thermo/activityCoefficient/ActivityModel.H"
#include "unitOperations/distillation/ColumnDecanter.H"

namespace Choupo
{
namespace columnInternal
{


inline const char* const kStageOneFeedRemedy =
    "Put the feed on stage 2, the stage below, or mix it into another feed"
    " upstream with a `mixer`.  (A SINGLE feed on stage 1 is carried by"
    " `model WangHenke;`.)";
inline const char* const kStageOneDrawRemedy =
    "Draw it from stage 2, or split it off the distillate downstream with a"
    " `splitter`.";


//  THE CONDENSER IS A DECLARED CHOICE, AND THE STAGE COUNT FOLLOWS FROM IT
//  (C123, 2026-10-21).  `nStages` counts the column's EQUILIBRIUM stages, top
//  to bottom; the partial reboiler is always the last of them.
//
//    total   (the default)  The condenser condenses ALL of the vapour leaving
//            stage 1 and is NOT an equilibrium stage, so it is not counted:
//            stage 1 is the TOP TRAY.  Reflux and distillate leave the drum as
//            one saturated liquid of the vapour's composition,
//                 x_D = y_1 = K_1 x_1,   at the bubble point of x_D,
//            and the reflux R D returns to stage 1 with that composition.  The
//            tray-1 balance  R D x_D + V_2 y_2 = L_1 x_1 + (R+1) D y_1  is the
//            same equation as  L_1 x_1 + D y_1 - V_2 y_2 = 0,  which is the row
//            every method writes -- so x_D = y_1 is not a mislabel.
//    partial  The condenser IS stage 1, an equilibrium stage: it returns its
//            liquid x_1 as the reflux (L_1 = R D) and sends the distillate as a
//            saturated VAPOUR  y_D = K_1 x_1  at T_1, its dew point.
//
//  The two have THE SAME material equations and differ in what stage 1 is,
//  the distillate's phase, the condenser duty, whether stage 1 is a tray, and
//  -- under `fullMESH` -- whether stage 1 carries an energy balance (a tray
//  does; a partial condenser's duty is free).  A source that counts a TOTAL
//  condenser as "stage 1" describes a column of N-1 equilibrium stages, which
//  is nStages N-1 here.
//
//  Why this was written down: the corpus held BOTH readings at once.  The
//  header, the Wang-Henke hydraulics and the tray count said "stage 1 is the
//  top tray"; the MESH hydraulics (V_0 = 0), the full-MESH stage-1 rows (no
//  energy balance, L_1 = R D), `docs/ai/unit-ops.md` and the Theory Guide
//  said "stage 1 is the total condenser" -- so one declaration gave a column
//  one more tray under Wang-Henke than under the MESH.  Declared in the
//  condenser's own block, beside its utility:
//      operation { condenser { type total|partial;  utility coolingWater; } }
//    decanter  (C538 B4) a total condenser whose condensate is cooled to a
//            declared T and split into two liquids by the flash's own LL
//            kernel; the reflux is one liquid (or a declared mix), the
//            distillate the rest.  `condenser { type decanter; T 313 K;
//            reflux organic; }`  (ColumnDecanter.H; simultaneous and fullMESH).
enum class CondenserType { total, partial, decanter };


struct CondenserTop
{
    scalar  D     = 0.0;   // distillate [kmol/s]
    sVector yD;            // its composition, y_1 normalised
    scalar  T1    = 0.0;   // stage 1 temperature [K]
    scalar  Tcond = 0.0;   // total: the temperature the condensate leaves at
    scalar  Vtop  = 0.0;   // total: the vapour into the condenser
    scalar  Vin   = 0.0;   // partial: the vapour rising into stage 1
    sVector y2;            // partial: its composition
    scalar  T2    = 0.0;   // partial: stage 2 temperature
    scalar  L1    = 0.0;   // partial: the reflux, the liquid leaving stage 1
    sVector x1;            // partial: its composition
    bool    decanter = false;   // decanter (C538 B4): the condensate is split at Tdec
    scalar  Lr    = 0.0;        // decanter: the reflux flow
    sVector xR;                 // decanter: the reflux composition
    sVector xDist;              // decanter: the distillate composition
    //  decanter-split: the reflux is two liquids side by side, priced layer by layer
    bool    decParts = false;
    scalar  aW = 1.0;           // share of the reflux that is the whole layer
    sVector xW, xS;             // the whole layer, the other layer
    //  total, when the distillate is NOT a declared liquid (its bubble point
    //  was not solved): the distillate's enthalpy [kW] priced on the state
    //  the stream CARRIES, so the condenser condenses only the reflux it
    //  returns and the distillate it actually publishes (DEV.md 4c C201
    //  item 3, `distillateEnthalpy`).
    bool    distillateCarried = false;
    scalar  Hdist = 0.0;
};


//  ONE ENTHALPY SURFACE FOR THE WHOLE COLUMN, AND IT IS THE STREAMS' ONE
//  (DEV.md 4c C169, 2026-10-26).
//
//  WHAT WAS WRONG.  The full MESH solved every stage's energy balance, the
//  condenser duty and the energy scale on `ThermoPackage::Hliquid` /
//  `Hvapour` -- a sensible datum per component with the vapour built as
//  Hliq_pure + a Watson latent heat -- while the streams the column
//  publishes, the reboiler plug beside that duty and the energy report all
//  price on the formation datum (`H_stream_formation`: h_ig - dHvap for a
//  liquid, h_ig + the EoS departure for a vapour).  The two surfaces differ
//  in their TEMPERATURE dependence, not by a per-component constant, so the
//  difference does not cancel on a stage that conserves every component.
//  Measured by an external audit and reproduced by
//  `check_column_thermo_consistency`: an interior stage of column06 that
//  closed to 2.5e-8 kW on the internal surface left 3.937574 kW on the
//  streams', column08 left 124.000623 kW on one stage, and the published
//  condenser duty differed from the streams' by 22.89 and 93.89 kW.  The
//  column's GLOBAL first law closed by construction -- Q_reboiler is the
//  plug dH - Q_condenser -- so no first-law gate could see any of it: the
//  2026-09-12 family ("the state a unit computes with is not the state its
//  streams carry"), on the one unit that family was thought closed on.
//
//  THE RULE.  Every enthalpy the column computes with -- the full MESH's
//  stage rows, its feeds, the reflux, the energy scale, the condenser duty
//  and the products in the reboiler plug -- is read off THIS object, which
//  prices a stage liquid and a stage vapour each on its OWN composition by
//  the function that prices the published streams.  So the stage balances,
//  the duties and the stream table are one surface, and under the full MESH
//  the reboiler plug equals the reboiler's own balance.
//
//  THE ONE OTHER SURFACE, DECLARED.  When a species in the feed carries no
//  formation datum the formation surface cannot price the column at all,
//  and the column falls back to the sensible datum (Hliquid / Hvapour) --
//  the degraded datum, ANNOUNCED once by `columnEnthalpySurface` below in
//  the words Flowsheet.cpp uses for the same decision.  Its results are
//  never published as the package's: the announcement says which surface
//  the duties are on, and the energy report (which needs the formation
//  datum) is UNAVAILABLE for such a stream anyway.
struct ColumnEnthalpy
{
    const ThermoPackage* thermo    = nullptr;
    scalar               P         = 0.0;
    bool                 formation = true;   // false: the announced sensible fallback

    //  [J/mol] a liquid of composition x at T.
    scalar hL(const sVector& x, scalar T) const { return hLat(x, T, P); }
    //  C765: the same liquid at a DECLARED pressure Pj (a stage's own; `hL` is it at P, the
    //  top, for the streams of the condenser).  The sensible fallback takes no pressure.
    scalar hLat(const sVector& x, scalar T, scalar Pj) const
    {
        columnwork::countH();
        return formation ? thermo->H_stream_formation(T, Pj, 0.0, x)
                         : thermo->Hliquid(T, x);
    }
    //  [J/mol of the amounts in y] a vapour.  A Newton trial's y = K x need
    //  not sum to one, and the EoS departure is a per-mole quantity of a
    //  NORMALISED composition, so the vapour is priced at y / sum(y) and
    //  scaled back by sum(y) -- at a converged stage sum(y) = 1 and this is
    //  exactly the published vapour's enthalpy.
    scalar hV(const sVector& y, scalar T) const { return hVat(y, T, P); }
    scalar hVat(const sVector& y, scalar T, scalar Pj) const
    {
        columnwork::countH();
        if (!formation) return thermo->Hvapour(T, y);
        scalar s = 0.0;
        for (auto v : y) s += v;
        if (!(s > 0.0)) return 0.0;
        sVector yn(y);
        for (auto& v : yn) v /= s;
        return s * thermo->H_stream_formation(T, Pj, 1.0, yn);
    }
    //  [J/mol] a state at a DECLARED quality vf and one composition z -- a
    //  quality blend, used only for a product of a single phase (vf 0 or 1,
    //  where it is that phase's own enthalpy) and for an inline `feeds`
    //  entry, which is a dict declaration with no state to resolve.
    scalar hQuality(scalar vf, const sVector& z, scalar T) const { return hQualityAt(vf, z, T, P); }
    scalar hQualityAt(scalar vf, const sVector& z, scalar T, scalar Pj) const
    {
        if (formation) return thermo->H_stream_formation(T, Pj, vf, z);
        if (vf >= 1.0) return thermo->Hvapour(T, z);
        if (vf <= 0.0) return thermo->Hliquid(T, z);
        return (1.0 - vf) * thermo->Hliquid(T, z) + vf * thermo->Hvapour(T, z);
    }
};



//  THE FEED'S THERMAL STATE LIVES IN THE STREAM  (2026-09-12)
//  ========================================================
//
//  `operation.feedQuality` was a SECOND HOME for a fact the stream already
//  carries, and the two were never reconciled on the single-feed paths.  What
//  that cost, measured on `column01_benzene_toluene`, this project's flagship
//  distillation tutorial, which students run:
//
//      0/feed          T 370 K;  vaporFraction 0.6972418857;   (=> q = 0.3028)
//      flowsheetDict   feedQuality 1.0;                        (=> saturated liquid)
//
//  The engine's own flash puts that feed at V/F = 0.697242, so the stream was
//  right and the dict was wrong.  The column read the dict, the first-law
//  report read the stream, and the plant lost 630.861080 kW -- 24.68 % of its
//  exchanged energy -- with the suite green, because a golden pins what a run
//  PRINTS and this run printed the same wrong number every time.
//
//  The fix is not a reconciliation rule; it is deleting the second home.  The
//  thermal state is RESOLVED here, once, from the stream -- and the resolution
//  is `flashState::twoPhaseSplit`, the SAME call `reporting/BalanceMath.H`
//  makes, so the state the column computes with and the state the balance
//  prices are one object rather than two conventions that agree by luck.
//
//  WHY RESOLVE RATHER THAN READ THE DECLARED FIELD.  A stream that declares no
//  `vaporFraction` is not thereby a liquid: it is unpinned, and an unpinned
//  (T, P, z) MEANS its own equilibrium (R-E2).  `stripper01_sour_water` and
//  `stripper02_sour_water_h2s` declare none, say `feedQuality 1.0`, and resolve
//  two-phase -- 12.794585 kW and 17.480393 kW, 10.4 % and 13.6 % of exchanged
//  energy, the WHOLE of each plant's first-law residual.  A rule that read only
//  the declared field would have left both untouched and looked complete.
//
//  This function is the one home for the whole question, because the column has
//  TWO solver paths that each used to answer it for themselves -- the same
//  reason `makeDistillate` above exists.
//  MOVED, 2026-09-12 (the evaporator chest-steam slice).  The struct and the
//  three-route resolution below it are now
//  `flashState::StreamThermalState` / `resolveStreamThermalState` in
//  `unitOperations/flash/StreamEquilibrium.H`, beside the `twoPhaseSplit`
//  primitive they call -- because a SECOND unit needed exactly this sentence
//  (the evaporator, which never read its chest steam's phase at all) and two
//  copies of a rule about second homes is the joke this file has already paid
//  for.  The alias keeps this file's own vocabulary: a column's inlet is a
//  FEED, and the reader here should not have to translate.
using FeedThermalState = flashState::StreamThermalState;

//  THE CMO FEED QUALITY IS THE ENTHALPIC q (DEV.md 4c C169 item 4; the C131
//  separations review's W4 and proposal P1, decided under C163).
//
//  WHAT WAS WRONG.  Both CMO models (Wang-Henke and `simultaneous`) took
//  q = 1 - vf.  A single-phase liquid has vf = 0, so q = 1 at ANY
//  temperature: column01 fed at 300 K published the same profile and the
//  same V_strip as at 364 K, to nine figures, while its reboiler plug rose by
//  the 260 kW of sensible heat the profile never saw -- a published traffic
//  that contradicted the published duty.  And the textbook q (1.29 there)
//  was REFUSED as a contradiction with the stream.
//
//  THE RULE.  Under constant molar overflow a feed's quality is the fraction
//  of a mole of it that joins the liquid on the feed stage:
//
//      q = (H_V,sat - H_F) / (H_V,sat - H_L,sat)
//
//  (Wankat ch. 4; Seader, Henley & Roper, the q-line), with H_F the feed's
//  enthalpy as the column prices it (`feedEnthalpy`), H_L,sat the feed's
//  composition as a saturated liquid at its bubble point and H_V,sat as a
//  saturated vapour at its dew point, all on the column's one surface
//  (`ColumnEnthalpy`).  q > 1 is a subcooled liquid, which condenses vapour
//  on the feed stage; q < 0 a superheated vapour, which evaporates liquid
//  there.  A component that cannot vaporise (K = 0) stays liquid in H_V,sat
//  and the dew point is its volatile part's.  A TWO-PHASE feed keeps
//  q = 1 - vf, its resolved liquid fraction -- the exact value at
//  saturation for a pure fluid and the one the CMO profile has always used.
//
//  WHEN IT CANNOT BE FORMED (a bubble or dew point that does not converge,
//  a feed with nothing volatile, a surface that cannot price a saturated
//  state) the column keeps 1 - vf and SAYS so, naming why -- never in
//  silence.
struct CmoFeedQuality
{
    scalar      q         = 1.0;
    bool        enthalpic = false;   //  q came from the enthalpies
    bool        fellBack  = false;   //  wanted the enthalpic q, could not form it
    scalar      Tbubble   = 0.0;
    scalar      Tdew      = 0.0;
    std::string why;                 //  the fall-back's reason
};


//  E_MV above 1: ONE announcement for the Wang-Henke path and the full MESH (C603 S2).
//  Prints nothing at or below 1 or under verbosity 1.
void announceMurphreeAboveOne(double Emv, int verbosity);

//  THE TWO KEY PURITIES ARE PUBLISHED FOR THE KEYS, NEVER FOR A POSITION (C504).
//  `x_D_LK` / `x_B_HK` used to read component 0 of the distillate and the LAST
//  component of the bottoms: right only for a binary written light to heavy.
//  Reversing `components` left every physical result equal to 4e-9 and moved
//  x_B_HK from 0.884 to 0.095 (found by the component-order proof, C492 T2).
//    1. `lightKey` + `heavyKey` in `operation {}` (the grammar the shortcut
//       column and the tray-efficiency block already use): published for them.
//    2. A binary with no declaration: the light component is the one with the
//       larger K, summed as ln(K_a/K_b) over ALL stages (an azeotrope inside
//       the column makes K cross 1 at one stage, the sum judges the column);
//       independent of list order.  A tie falls back to list order, announced.
//    3. Three or more components, no declaration: the two names are NOT
//       published (they would mean nothing); `x_D_<name>` and `x_B_<name>` are,
//       for every component, and one line says how to declare the keys.
template <class Kpis>
void publishKeyKpis(Kpis& kpis, const ThermoPackage& thermo, const DictPtr& operDict,
                    const std::string& unit, const sVector& xD, const sVector& xB,
                    const std::vector<sVector>& Kst,
                    std::pair<std::string, std::string>* keyNames = nullptr)
{
    //  `keyNames` (C736 S1a): the two component names the keys resolved to, for
    //  the unit's headline() -- the SAME decision, never a second one.  Left
    //  empty when no key pair is published.
    if (keyNames) *keyNames = {};
    const std::size_t n = xD.size();
    if (n == 1)
    {
        kpis["x_D_LK"] = xD[0]; kpis["x_B_HK"] = 0.0;
        if (keyNames) *keyNames = { thermo.comp(0).name(), thermo.comp(0).name() };
        return;
    }
    const bool hasL = operDict->found("lightKey"), hasH = operDict->found("heavyKey");
    if (hasL != hasH)
        throw std::runtime_error("DistillationColumn '" + unit + "': declare BOTH"
            " `lightKey` and `heavyKey` in operation {} (got only one).");
    if (hasL)
    {
        const std::size_t lk = thermo.indexOf(operDict->lookupWord("lightKey"));
        const std::size_t hk = thermo.indexOf(operDict->lookupWord("heavyKey"));
        if (lk == hk)
            throw std::runtime_error("DistillationColumn '" + unit
                + "': `lightKey` and `heavyKey` name the same component.");
        kpis["x_D_LK"] = xD[lk];
        kpis["x_B_HK"] = xB[hk];
        if (keyNames) *keyNames = { thermo.comp(lk).name(), thermo.comp(hk).name() };
        return;
    }
    if (n == 2)
    {
        scalar sum = 0.0;
        for (const auto& K : Kst)
            if (K.size() == 2 && K[0] > 0.0 && K[1] > 0.0) sum += std::log(K[0] / K[1]);
        std::size_t lk = 0;
        if (sum < 0.0) lk = 1;
        else if (sum == 0.0)
            std::cout << "  [column] " << unit << ": the two components have the same"
                         " K on every stage; light key taken as the first in the list."
                         "  Declare `lightKey` and `heavyKey` in operation {}.\n";
        kpis["x_D_LK"] = xD[lk];
        kpis["x_B_HK"] = xB[1 - lk];
        if (keyNames) *keyNames = { thermo.comp(lk).name(), thermo.comp(1 - lk).name() };
        return;
    }
    for (std::size_t i = 0; i < n; ++i)
    {
        kpis["x_D_" + thermo.comp(i).name()] = xD[i];
        kpis["x_B_" + thermo.comp(i).name()] = xB[i];
    }
    std::cout << "  [column] " << unit << ": " << n << " components and no keys declared:"
                 " x_D_LK / x_B_HK are not published; x_D_<component> and x_B_<component>"
                 " are.  Declare `lightKey <name>; heavyKey <name>;` in operation {} to"
                 " publish them.\n";
}

// ---- declarations (definitions in the file named on each line) ----------

//  ColumnCommon.cpp
[[noreturn]] void refuseStageOneTerm(const std::string& unit,
                                     const std::string& what,
                                     const std::string& remedy);

CondenserType readCondenserType(const DictPtr&     operDict,
                                const std::string& unit,
                                int                verbosity);

sVector normalisedVapour(const sVector& K, const sVector& x);

bool vapourFugacityDependsOnY(const ThermoPackage& thermo);

bool gammaTimesTemperatureFactorK(const ThermoPackage& thermo);

sVector stageVapourK(const ThermoPackage& thermo, scalar T, scalar P,
                     const sVector& x, const sVector* ySeed = nullptr,
                     bool* converged = nullptr);

scalar bubbleTWithItsVapour(const ThermoPackage& thermo, const sVector& x,
                            scalar P, scalar Tguess, scalar tol,
                            bool* converged = nullptr, sVector* yOut = nullptr);

void announceUnconvergedVapour(const std::string& unit);

ProcessStream makeDistillate(const ThermoPackage& thermo,
                             const sVector&       xD,
                             scalar               D,
                             scalar               P,
                             scalar               T_topTray,
                             CondenserType        condenser);

std::string sciStr(scalar v);

//  ColumnEnthalpy.cpp
ClosureVariable reboilerClosure(scalar Q_plug, std::optional<scalar> Q_own,
                                bool fullMesh, scalar termsMagnitude,
                                const std::string& whyNoRoute);

ColumnEnthalpy columnEnthalpySurface(const ThermoPackage& thermo, scalar P,
                                     const std::vector<std::pair<scalar, sVector>>& feeds);

scalar refluxEnthalpy(const ColumnEnthalpy& h, const sVector& xWhole, const sVector& xSplit,
                      scalar aW, scalar T_whole, scalar T_split);
scalar refluxEnthalpy(const ColumnEnthalpy& h, const sVector& x, scalar T);

scalar condenserDuty(const ColumnEnthalpy& h, CondenserType condenser,
                     const CondenserTop& t);

scalar distillateEnthalpy(const ProcessStream& d, const ColumnEnthalpy& hs,
                          const ThermoPackage& thermo);

//  ColumnFeed.cpp
FeedThermalState resolveFeedThermalState(const DictPtr&       feedDict,
                                         scalar               T,
                                         scalar               P,
                                         const sVector&       z,
                                         const ThermoPackage& thermo,
                                         const std::string&   unitName);

scalar feedEnthalpy(const FeedThermalState& st,
                    scalar                  F,
                    scalar                  T,
                    scalar                  P,
                    const sVector&          z,
                    const ThermoPackage&    thermo,
                    const ColumnEnthalpy&   h);

CmoFeedQuality cmoFeedQuality(const FeedThermalState& st, scalar T,
                              scalar Pfeed, scalar P,
                              const sVector& z, const ThermoPackage& thermo,
                              const ColumnEnthalpy& h);

std::string feedQualityOrigin(const FeedThermalState& st, const CmoFeedQuality& fq);

void announceFeedQuality(const std::string& unit, const std::string& feed,
                         const FeedThermalState& st, const CmoFeedQuality& fq,
                         scalar T, int verbosity);

void refuseContradictoryFeedQuality(const DictPtr&     operDict,
                                    const DictPtr&     feedDict,
                                    const FeedThermalState& st,
                                    const CmoFeedQuality&   fq,
                                    scalar             T,
                                    const std::string& unitName);

//  ColumnWangHenke.cpp
sVector thomas(const sVector& A,
               const sVector& B,
               const sVector& C,
               sVector D);

std::string cmoModelLine(const std::string& unit);

} // namespace columnInternal
} // namespace Choupo

#endif
