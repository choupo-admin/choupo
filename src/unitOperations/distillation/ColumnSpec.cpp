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

//  ColumnSpec.cpp -- reading a column's dictionary (C566 S4a).  The bodies are
//  the lookups of `DistillationColumn::solveSimultaneous`, moved verbatim.

#include "unitOperations/distillation/ColumnSpec.H"
#include "unitOperations/reactor/ReactionHeat.H"
#include "thermo/reaction/Reaction.H"
#include "thermo/reaction/ReactionRate.H"
#include <cmath>
#include <cstdio>
#include <functional>
#include <limits>
#include <map>
#include <memory>
#include <stdexcept>

namespace
{
//  C587: a stage or a share in a refusal sentence, as the author typed it (16, 1.5, 0.7),
//  never std::to_string's six fixed decimals; 15 significant digits, enough to show a sum 1e-12 off 1.
std::string shareNum(double v)
{
    char b[40];
    std::snprintf(b, sizeof b, "%.15g", v);
    return b;
}
} // namespace

namespace Choupo
{
namespace columnInternal
{

ColumnSpec readColumnSpec(const DictPtr& dict, const ThermoPackage& thermo, int verbosity,
                          const UnitOperation::Companion* decOwn,
                          const std::function<columnDecanter::Spec()>& readDecanterFn,
                          scalar decanterR)
{
    auto operDict = dict->subDict("operation");
    //  A REACTIVE FULL MESH CARRIES THE REACTION (DEV.md 4c C231, C233).
    //  C169 refused `model fullMESH;` over a `reaction {}` because the stage
    //  rows carried no extent; they do now: the equilibrium extents as
    //  unknowns (component rows -nu_i xi, total rows -sumNu xi, NO
    //  heat-of-reaction term -- the energy rows price on the elements datum,
    //  which already holds it), or, for a `kinetics {}` block, the extent
    //  COMPUTED per reactive stage from the rate and the catalyst mass.
    //  Where this column's advisories begin (the failure diagnosis reads
    //  only what THIS solve raised, ColumnDiagnosis.H).
    const bool fullMeshWord = [&] {
        const std::string m = dict->lookupWordOrDefault(
            "model", operDict->lookupWordOrDefault("method", "WangHenke"));
        return m == "fullMESH" || m == "MESH" || m == "NaphtaliSandholm";
    }();
    //  MURPHREE VAPOUR EFFICIENCY IN THE MESH ROWS (C538).  The vapour is not an
    //  unknown of either Newton below: it is eliminated, y_j = K_j x_j.  With a
    //  declared efficiency the elimination becomes a recursion from the reboiler
    //  upwards,
    //
    //      y_j = y_{j+1} + E_MV ( y*_j - y_{j+1} ),      y*_j = K_j x_j,
    //
    //  on every TRAY; the reboiler (last stage) and a partial condenser (stage 1)
    //  are equilibrium devices, as on the Wang-Henke path.  Stages count from the
    //  top; under a total condenser stage 1 is the top tray.  Every balance row
    //  then reads this y; the summation row  sum_i y_j,i = 1  still puts the
    //  liquid at its bubble point (sum y_{j+1} = 1 below it).  y_j now depends on
    //  every stage below, so the Jacobian is no longer block-tridiagonal: the
    //  structure is NOT declared and the Newton takes the dense finite-difference
    //  Jacobian, said aloud.  E_MV = 1 never enters this code: same bytes.
    //  On a stage with TWO LIQUIDS y*_j is the vapour in equilibrium with both
    //  (equal activities: K^I x^I = K^II x^II), so the definition does not
    //  depend on which liquid is named; the overall liquid x_j has no K of its
    //  own and is not used.  A modelling choice, printed when it applies.
    const scalar EmvMesh = operDict->lookupScalarOrDefault("murphreeEfficiency", 1.0);
    if (EmvMesh <= 0.0)
        throw std::runtime_error("DistillationColumn: murphreeEfficiency must be "
            "POSITIVE -- a tray that transfers nothing is not a tray");
    const bool murphreeMesh = (EmvMesh != 1.0);
    // A MULTI-FEED column takes its feeds as flowsheet STREAMS (`inputs (...)` ->
    // `inputStreams`), so the plant-boundary mass + energy balance sees them.  A
    // single-feed column keeps the legacy `in feed;` (-> `feed{}` + `composition{}`).
    const bool   multiFeed = dict->found("inputStreams");
    const DictPtr feedDict = multiFeed ? nullptr : dict->subDict("feed");
    const DictPtr compDict = multiFeed ? nullptr : dict->subDict("composition");

    const scalar P  = multiFeed
        ? operDict->lookupScalar("P", Dims::pressure)
        : operDict->lookupScalarOrDefault("P", feedDict->lookupScalar("P", Dims::pressure),
                                          Dims::pressure);

    const std::size_t n = thermo.n();
    auto readComp = [&](const DictPtr& cd) {
        sVector zz(n, 0.0); scalar s = 0.0;
        for (const auto& k : cd->keys()) zz[thermo.indexOf(k)] = cd->lookupScalar(k);
        for (auto v : zz) s += v;
        if (s > 0.0) for (auto& v : zz) v /= s;
        return zz;
    };

    const std::size_t N  = static_cast<std::size_t>(operDict->lookupScalar("nStages"));
    //  THE COLUMN'S TWO DEGREES OF FREEDOM (C231).  Either (refluxRatio,
    //  distillateRate) -- the form every column here has always taken -- or
    //  (bottomsRate, boilupRatio), the form a reactive column is usually
    //  specified in: with a mole-changing reaction D is no longer F - B, so D
    //  becomes an unknown of the full MESH closed by the top balance.  Any
    //  other mixture of the four keys refuses by name.
    const bool hasR  = operDict->found("refluxRatio");
    const bool hasD  = operDict->found("distillateRate");
    const bool hasBr = operDict->found("bottomsRate");
    const bool hasBu = operDict->found("boilupRatio");
    const bool specBoil = hasBr || hasBu;
    const CondenserType condenser = readCondenserType(operDict, dict->name(), verbosity);
    const bool decant = (condenser == CondenserType::decanter);
    columnDecanter::Spec decSpec;
    //  `condenser { thermo <variant>; }`: the package handed over through the one door
    //  (UnitOperation::setCompanion) goes into the Spec and is picked INSIDE ColumnDecanter;
    //  this file passes the column's package everywhere and never sees the other.

    if (decOwn && !decant)
        throw std::runtime_error("DistillationColumn '" + dict->name() + "': `condenser { thermo "
            + decOwn->variant + "; }` selects a property variant for the condenser, and only"
              " `type decanter` reads one (it decides the liquid-liquid split).");
    if (decant) decSpec = readDecanterFn();
    const bool partialCond = (condenser == CondenserType::partial);
    const bool murphreeTopIsDevice = partialCond;   // a decanter, like a total condenser, sits above tray 1
    //  C765 S1b: THE PRESSURE PROFILE.  `operation.P` is the pressure of stage 1; a block
    //  `pressureProfile { model linear; trayDrop <dP>; }` (or `bottom <P_N>;`) says how it rises
    //  down the trays.  Stage 1 .. the first tray carry P itself (a total condenser: stage 1 IS
    //  the first tray; a partial condenser: stage 2); every tray below adds one drop; the reboiler
    //  (stage N) is the bottom of the last tray's drop.  `bottom` is ASSIGNED to stage N, never
    //  recomputed from the sum.  Absent: every entry is the SAME double P (bit-equal to a scalar).
    bool hasPressureProfile = false;
    const sVector Pstage = readPressureProfile(dict, operDict, N, partialCond, P, hasPressureProfile);
    //  TWO LIQUIDS ON A STAGE (C538 P3a): `liquidPhases one;` (default, the path every column has)
    //  or `two;` -- solve one liquid first, test every stage, carry the flagged stages as two liquids.
    const std::string liqWord = operDict->lookupWordOrDefault("liquidPhases", "one");
    if (liqWord != "one" && liqWord != "two")
        throw std::runtime_error("DistillationColumn '" + dict->name() + "': operation"
            " `liquidPhases` must be `one` (default) or `two`, got '" + liqWord + "'.");
    const bool twoLiq = (liqWord == "two");
    //  SUBCOOLED REFLUX ON THE FULL MESH (C603 S1).  `refluxTemperature` T_R prices the
    //  reflux R D entering stage 1's energy row at hL(y_D, T_R) instead of at the bubble
    //  point of y_D; the internal reflux L_1 is the unknown that row solves for, so no phi
    //  loop.  The constant-molal-overflow MESH has no stage energy row to carry it.  A
    //  partial condenser (stage 1 is the condenser, its liquid at equilibrium), a decanter
    //  (its own `T`), reflux shares and two liquids are refused until a case needs them.
    const bool hasRefluxT = operDict->found("refluxTemperature");
    scalar Treflux = 0.0;
    if (hasRefluxT)
    {
        const std::string u = "DistillationColumn '" + dict->name()
            + "': `refluxTemperature` (subcooled reflux)";
        if (!fullMeshWord)
            throw std::runtime_error(u + " is read by `model fullMESH;` (the reflux priced"
                " inside stage 1's energy row) and by `model WangHenke;` (the internal reflux"
                " 1 + phi times the external).  The constant-molal-overflow MESH (`model"
                " simultaneous;`) has no stage energy row and returns saturated reflux;"
                " select one of the two or remove the key.");
        if (partialCond)
            throw std::runtime_error(u + " needs a TOTAL condenser: with `condenser { type"
                " partial; }` stage 1 is the condenser and its liquid leaves at equilibrium.");
        if (decant)
            throw std::runtime_error(u + " is not combined with a decanter: the decanter's"
                " own `T` is the temperature its reflux returns at.");
        if (twoLiq)
            throw std::runtime_error(u + " is not combined with `liquidPhases two;` yet:"
                " a one-liquid enthalpy at T_R could sit inside a liquid-liquid gap.");
        Treflux = operDict->lookupScalar("refluxTemperature", Dims::temperature);
        if (!(Treflux > 0.0))
            throw std::runtime_error(u + " must be a positive absolute temperature.");
    }
    //  C538 P3c: a decanter COEXISTS with split stages -- its rows ride at the Newton's tail
    //  (ColumnDecanter.H) and the padded stage blocks sit in front of them.
    if (twoLiq && specBoil)
        throw std::runtime_error("DistillationColumn '" + dict->name() + "': `liquidPhases two;` is built"
            " for the (refluxRatio, distillateRate) columns and for the decanter column;"
            " `bottomsRate` / `boilupRatio` is not combined with split stages yet.");
    scalar R = 0.0, D = 0.0, Bspec = 0.0, boilup = 0.0;
    if (specBoil)
    {
        if (!(hasBr && hasBu) || hasR || hasD)
            throw std::runtime_error("DistillationColumn '" + dict->name()
                + "': the column's two specifications are either"
                " (`refluxRatio`, `distillateRate`) or (`bottomsRate`,"
                " `boilupRatio`) -- both keys of ONE pair and none of the"
                " other.  Found:" + std::string(hasR ? " refluxRatio" : "")
                + (hasD ? " distillateRate" : "") + (hasBr ? " bottomsRate" : "")
                + (hasBu ? " boilupRatio" : "") + ".  A third specification"
                " would over-determine the column; one missing leaves it"
                " under-determined.");
        if (!fullMeshWord)
            throw std::runtime_error("DistillationColumn '" + dict->name()
                + "': `bottomsRate` / `boilupRatio` close the top balance for"
                " the distillate through the full MESH's total rows; declare"
                " `model fullMESH;` (the constant-molal-overflow methods take"
                " `refluxRatio` and `distillateRate`).");
        if (!partialCond)
            throw std::runtime_error("DistillationColumn '" + dict->name()
                + "': `bottomsRate` / `boilupRatio` are implemented with a"
                " PARTIAL condenser (`condenser { type partial; }`: stage 1 is"
                " the condenser and the distillate leaves as vapour).  With a"
                " total condenser declare `refluxRatio` and `distillateRate`.");
        Bspec  = operDict->lookupScalar("bottomsRate", Dims::molarFlow);
        boilup = operDict->lookupScalar("boilupRatio");
        if (!(Bspec > 0.0) || !(boilup > 0.0))
            throw std::runtime_error("DistillationColumn '" + dict->name()
                + "': `bottomsRate` and `boilupRatio` must be positive.");
    }
    else if (decant && decSpec.mode == columnDecanter::Spec::SplitMode::product)
    {
        //  decanter-split: the layer's product IS the distillate; the returned share of the
        //  layer is free, and `refluxRatio` closes it (it replaces the lever row).
        const std::string o = decSpec.other();
        if (!hasR)
            throw std::runtime_error("DistillationColumn '" + dict->name() + "': `condenser { " + o
                + " { product; } }` fixes the " + o + " layer's product and leaves the share of that"
                " layer returned to the column free: declare `refluxRatio` (reflux / distillate) to"
                " close it, or declare the share instead, `" + o + " { reflux <fraction>; }`.");
        D = decSpec.product;
        if (hasD)
        {
            const scalar Dd = operDict->lookupScalar("distillateRate", Dims::molarFlow);
            if (std::abs(Dd - D) > 1.0e-9 * std::max(D, Dd))
                throw std::runtime_error("DistillationColumn '" + dict->name() + "': `distillateRate` ("
                    + std::to_string(Dd * 3600.0) + " kmol/h) and `condenser { " + o + " { product; } }` ("
                    + std::to_string(D * 3600.0) + " kmol/h) are the SAME stream and disagree.  Keep one.");
        }
        R = operDict->lookupScalar("refluxRatio");
        if (!(R > 0.0))
            throw std::runtime_error("DistillationColumn '" + dict->name() + "': `refluxRatio` must be positive.");
        decSpec.Rspec = R;
    }
    else if (decant)
    {
        if (hasR && decSpec.mode == columnDecanter::Spec::SplitMode::fraction)
            throw std::runtime_error("DistillationColumn '" + dict->name() + "': `refluxRatio` with"
                " `condenser { " + decSpec.other() + " { reflux " + std::to_string(decSpec.phi) + "; } }`:"
                " the declared share fixes the reflux, so R is a RESULT.  Remove `refluxRatio`, or"
                " declare the layer's product instead of its share (`" + decSpec.other()
                + " { product <flow>; }`), which takes `refluxRatio`.");
        if (hasR)
            throw std::runtime_error("DistillationColumn '" + dict->name() + "': `refluxRatio` with"
                " `condenser { type decanter; reflux " + decSpec.word + "; }`: the decanter returns the"
                " WHOLE " + decSpec.word + " layer, so it fixes the reflux and R is a RESULT (printed in"
                " the decanter block), not a specification.  Remove `refluxRatio`; the column's"
                " specification is `distillateRate`.");
        if (!hasD)
            throw std::runtime_error("DistillationColumn '" + dict->name() + "': a decanter column is"
                " specified by `distillateRate` alone (the decanter fixes the reflux).");
        R = decanterR;
        D = operDict->lookupScalar("distillateRate", Dims::molarFlow);
    }
    else
    {
        R = operDict->lookupScalar("refluxRatio");
        D = operDict->lookupScalar("distillateRate", Dims::molarFlow);
    }

    // ---- per-stage feed / side-draw maps -------------------------------
    //  General Rigorous-column staircase: any stage may receive a feed and/or
    //  bleed a liquid (U) or vapour (W) side draw.  The single `feed{}` block
    //  is feed #1 (backward compatible); extra `feeds(...)` and `sideDraws(...)`
    //  lists add more.  Feeds on the same stage are merged (mole-weighted z, q).
    std::vector<scalar>  Ffeed(N, 0.0), feedLiq(N, 0.0), feedTmol(N, 0.0),
                         Udraw(N, 0.0), Wdraw(N, 0.0);
    std::vector<sVector> feedComp(N, sVector(n, 0.0));
    //  EVERY FEED IS KEPT AS ITSELF for the full MESH's stage energy rows
    //  (C131 review, 2026-10-25).  The rows used to price stage j's feed as
    //  q hL(z, T) + (1-q) hV(z, T) on the MERGED per-stage scalars: a quality
    //  blend at the overall composition for a two-phase feed (the 5.51 kW
    //  `feedEnthalpy` below exists to avoid, on column01), and a
    //  molar-average temperature for two feeds sharing a stage.  The duty
    //  block below prices the same feed at its equilibrium (x, y), so under
    //  `fullMESH` the profile was solved against one feed enthalpy and the
    //  reboiler duty closed against another.  Each feed is priced once, by
    //  its own state, in `stageFeedEnthalpy` below -- through `feedEnthalpy`,
    //  the duty's own home, and on the duty's own surface (C169).
    std::vector<FeedRecord> feedRecords;
    //  C587 S-B3a1: `split` spreads ONE feed over stages, phi F on each; the record stays one.
    using Split = std::vector<std::pair<std::size_t, scalar>>;
    auto addFeed = [&](std::size_t j, scalar Ff, scalar qf, scalar Tff, const sVector& zf,
                       const FeedThermalState* st = nullptr, scalar Pff = 0.0,
                       const Split& split = Split{}) {
        if (split.empty())
        {
            Ffeed[j] += Ff; feedLiq[j] += qf * Ff; feedTmol[j] += Ff * Tff;
            for (std::size_t i = 0; i < n; ++i) feedComp[j][i] += Ff * zf[i];
        }
        else
            for (const auto& [s, phi] : split)
            {
                const scalar Fs = phi * Ff;
                Ffeed[s] += Fs; feedLiq[s] += qf * Fs; feedTmol[s] += Fs * Tff;
                for (std::size_t i = 0; i < n; ++i) feedComp[s][i] += Fs * zf[i];
            }
        FeedRecord r; r.j = j; r.F = Ff; r.q = qf; r.T = Tff; r.z = zf; r.P = Pff;
        r.split = split;
        if (st) r.state = *st;
        feedRecords.push_back(std::move(r));
    };
    //  A feed entry's `stages ( { stage <s>; share <phi>; } ... )` (C587 S-B3a1; the short form
    //  `stage <s>;` is unchanged).  Shares in [0, 1] summing to 1 within 1e-12; each stage in
    //  range and refused on stage 1 like any feed.  Returns the split (0-based) or empty.
    bool feedSplit = false;
    auto readFeedSplit = [&](const DictPtr& fe, const std::string& what) -> Split
    {
        Split sp;
        if (!fe->found("stages")) return sp;
        if (fe->found("stage"))
            throw std::runtime_error("DistillationColumn '" + dict->name() + "': " + what
                + " declares both `stage` and `stages (...)`; keep one.");
        scalar sum = 0.0;
        for (const auto& e : fe->lookupDictList("stages"))
        {
            const scalar sr = e->lookupScalar("stage");
            const scalar phi = e->lookupScalar("share");
            const std::size_t st = static_cast<std::size_t>(sr);
            if (!(sr >= 1.0) || st > N || static_cast<scalar>(st) != sr)
                throw std::runtime_error("DistillationColumn '" + dict->name() + "': " + what
                    + ": a `stages` entry names stage " + shareNum(sr) + ", outside 1.."
                    + std::to_string(N) + ".");
            if (st == 1) refuseStageOneTerm(dict->name(), what, kStageOneFeedRemedy);
            if (!(phi >= 0.0 && phi <= 1.0))
                throw std::runtime_error("DistillationColumn '" + dict->name() + "': " + what
                    + ": a feed share must lie in [0, 1]; stage " + std::to_string(st)
                    + " declares " + shareNum(phi) + ".");
            sum += phi;
            sp.emplace_back(st - 1, phi);
        }
        if (sp.empty() || !(std::abs(sum - 1.0) <= 1.0e-12))
            throw std::runtime_error("DistillationColumn '" + dict->name() + "': " + what
                + ": the feed shares must sum to 1 (within 1e-12); they sum to "
                + shareNum(sum) + ".");
        feedSplit = true;
        return sp;
    };

    // Representative primary-feed scalars (initial-guess anchor, profile
    // marker).  The per-stage arrays above carry the real physics.
    scalar       Tf = 0.0;
    std::size_t  NF = 0;
    sVector      z(n, 0.0);

    //  EVERY FEED'S THERMAL STATE IS RESOLVED FROM ITS STREAM, IN BOTH
    //  BRANCHES (the single-feed one since 2026-09-12; the multi-feed one
    //  since 2026-10-05, DEV.md §4d D1, decided by Vítor in C35).  Each
    //  resolution is kept with its FEED (`FeedRecord`, above) so the duty
    //  block and the full MESH's energy rows can price a two-phase feed at
    //  its equilibrium compositions (x, y), the rule `reporting/BalanceMath.H`
    //  prices the same stream by -- feed by feed, so two feeds sharing a
    //  stage are two terms (until C131 such a stage kept the blend at its
    //  merged q).  The multi-feed branch used to read each stream's CARRIED
    //  `vf`, so an unpinned feed that resolves vapour or two-phase reached the
    //  MESH as a liquid -- not live on the corpus that day (measured, see
    //  DEV.md D1).

    //  A feed's pressure: its own when the stream carries one, else the pressure of the stage
    //  that receives it (uniform column: P itself).  On a profile column a stream feed whose own
    //  pressure is BELOW the stage's is refused: the stage cannot take a feed that cannot flow in.
    auto feedPressure = [&](const DictPtr& sd, const std::string& sName, std::size_t j0,
                            const Split& split) -> scalar
    {
        if (!sd->found("P")) return Pstage[j0];
        const scalar Pf = sd->lookupScalar("P", Dims::pressure);
        if (hasPressureProfile)
        {
            std::vector<std::size_t> at;
            if (split.empty()) at.push_back(j0);
            else for (const auto& sp : split) if (sp.second > 0.0) at.push_back(sp.first);
            for (std::size_t j : at)
                if (Pf < Pstage[j])
                    throw std::runtime_error("DistillationColumn '" + dict->name() + "': feed '" + sName
                        + "' arrives at " + std::to_string(Pf * 1.0e-3) + " kPa, BELOW the pressure of"
                        " stage " + std::to_string(j + 1) + " (" + std::to_string(Pstage[j] * 1.0e-3)
                        + " kPa) on the declared `pressureProfile`: it cannot flow into that stage."
                        "  Raise the feed pressure or feed a stage higher up.");
        }
        return Pf;
    };

    if (multiFeed)   // ---- feeds are flowsheet streams, mapped to stages ----------
    {
        std::map<std::string, DictPtr> byName;
        for (const auto& s : dict->lookupDictList("inputStreams")) byName[s->name()] = s;
        if (!operDict->found("feeds"))
            throw std::runtime_error("DistillationColumn: a multi-input column needs "
                "`operation { feeds ( { stream <name>; stage <k>; } ... ); }` to map each "
                "input stream to a stage.");
        bool first = true;
        for (const auto& fe : operDict->lookupDictList("feeds"))
        {
            const std::string sName = fe->lookupWord("stream");
            const Split split = readFeedSplit(fe, "feed '" + sName + "'");
            const std::size_t st = split.empty()
                ? static_cast<std::size_t>(fe->lookupScalar("stage")) : split.front().first + 1;
            if (st < 1 || st > N)
                throw std::runtime_error("DistillationColumn: a feed `stage` is out of range.");
            if (st == 1)
                refuseStageOneTerm(dict->name(), "feed '" + sName + "'",
                                   kStageOneFeedRemedy);
            auto it = byName.find(sName);
            if (it == byName.end())
                throw std::runtime_error("DistillationColumn: feed stream '" + sName
                    + "' is not among the column's `inputs (...)`.");
            const auto& sd = it->second;
            const scalar  Ff  = sd->lookupScalar("F", Dims::molarFlow);
            const scalar  Tfe = sd->lookupScalar("T", Dims::temperature);
            const sVector zf  = readComp(sd->subDict("composition"));
            // The feed's thermal state lives in the STREAM (information follows the
            // streams): the McCabe--Thiele quality q = 1 - vf, with vf what the
            // stream MEANS -- its declaration when pinned, its producer's answer
            // when produced, and otherwise its own equilibrium at (T, P, z),
            // single phase included (the same one home as the single-feed
            // branch).  A redundant operation.feeds.quality that DISAGREES is
            // exactly the column08-class silent bug (a vapour feed declared
            // liquid) -> REFUSE it loudly.
            const scalar Pfe = feedPressure(sd, sName, st - 1, split);
            const FeedThermalState fst =
                resolveFeedThermalState(sd, Tfe, Pfe, zf, thermo, dict->name());
            //  q is set below, from the feed's enthalpy (C169), and a declared
            //  `quality` is cross-checked against THAT.
            addFeed(st - 1, Ff, 1.0 - fst.vf, Tfe, zf, &fst, Pfe, split);
            feedRecords.back().name = sName;
            if (fe->found("quality"))
                feedRecords.back().qDeclared = fe->lookupScalar("quality");
            if (first) { Tf = Tfe; NF = st; z = zf; first = false; }
        }
    }
    else             // ---- legacy single feed{} block + feedStage ----------------
    {
        Tf = feedDict->lookupScalar("T", Dims::temperature);
        NF = static_cast<std::size_t>(operDict->lookupScalar("feedStage"));
        if (NF < 1 || NF > N)
            throw std::runtime_error("DistillationColumn(simultaneous): feedStage "
                "must be 2..nStages");
        if (NF == 1)
            refuseStageOneTerm(dict->name(), "the feed (`feedStage 1`)",
                               kStageOneFeedRemedy);
        z = readComp(compDict);
        //  SAME RULE AS WANG-HENKE, and the same one home reached from both --
        //  this branch used to read `feedQuality` with its own default, which
        //  is how one defect came to have two transcriptions.
        const scalar Pfp = feedPressure(feedDict, "the feed", NF - 1, Split{});
        const FeedThermalState primaryFeedState =
            resolveFeedThermalState(feedDict, Tf, Pfp, z, thermo, dict->name());
        //  Cross-checked below, against the q the column uses (C169).
        addFeed(NF - 1, feedDict->lookupScalar("F", Dims::molarFlow),
                1.0 - primaryFeedState.vf, Tf, z, &primaryFeedState, Pfp);
        feedRecords.back().name =
            feedDict->lookupWordOrDefault("streamName", "the feed");

        // legacy INLINE extra feeds (a side channel -- NOT on the flowsheet graph,
        // so the plant-boundary balance misses them; prefer `inputs (...)` streams).
        if (operDict->found("feeds"))
            for (const auto& fe : operDict->lookupDictList("feeds"))
            {
                const Split split = readFeedSplit(fe, "an inline `feeds` entry");
                const std::size_t st = split.empty()
                    ? static_cast<std::size_t>(fe->lookupScalar("stage")) : split.front().first + 1;
                if (st < 1 || st > N)
                    throw std::runtime_error("DistillationColumn: a feed `stage` is out of range.");
                if (st == 1)
                    refuseStageOneTerm(dict->name(), "an inline `feeds` entry",
                                       kStageOneFeedRemedy);
                const scalar Ff = fe->lookupScalar("F", Dims::molarFlow);
                const scalar qf = fe->lookupScalarOrDefault("quality", 1.0);
                const scalar Tfe = fe->lookupScalarOrDefault("T", Tf, Dims::temperature);
                addFeed(st - 1, Ff, qf, Tfe, readComp(fe->subDict("composition")),
                        nullptr, 0.0, split);
                //  An inline feed is a dict declaration, not a stream: it has
                //  no state to resolve, so it is priced at its declared q (a
                //  blend at its own z).  Its q DEFAULTS to 1 when `quality` is
                //  not declared, and that default is not announced -- a gap
                //  recorded in docs/design/review-c131-separations.md (M5).
                //  No corpus case uses an inline feed.
            }
    }
    // side draws:  sideDraws ( { stage k; phase liquid|vapor; rate ..; } ... )
    std::size_t nDraws = 0;
    if (operDict->found("sideDraws"))
        for (const auto& dr : operDict->lookupDictList("sideDraws"))
        {
            const std::size_t st = static_cast<std::size_t>(dr->lookupScalar("stage"));
            if (st < 1 || st > N)
                throw std::runtime_error("DistillationColumn: a sideDraw `stage` is out of range.");
            if (st == 1)
                refuseStageOneTerm(dict->name(), "a side draw", kStageOneDrawRemedy);
            const scalar rate = dr->lookupScalar("rate", Dims::molarFlow);
            //  Same rule as the `model` slot above (2026-09-07): the else was
            //  a catch-all, so `phase vapou;` drew LIQUID -- byte-identical to
            //  a liquid draw, while the vapour draw it asked for moves the
            //  reboiler duty by 10 %.  A declared word the site does not know
            //  refuses.
            const std::string ph = dr->lookupWordOrDefault("phase", "liquid");
            if (ph != "liquid" && ph != "vapor" && ph != "vapour" && ph != "V")
                throw std::runtime_error("DistillationColumn: "
                    + registryRefusal::message("side-draw phase", ph,
                        {"liquid", "vapour", "vapor", "V"}, "Accepted"));
            if (ph == "vapor" || ph == "vapour" || ph == "V") Wdraw[st - 1] += rate;
            else                                              Udraw[st - 1] += rate;
            ++nDraws;
        }

    //  C587 S-B3a1: THE REFLUX RETURNED BY SHARES, `refluxReturn ( { stage <k>; share <c>; } ... )`.
    //  The stages above the topmost share receive no liquid (dry); the CMO phase only, on the
    //  plain (refluxRatio, distillateRate) total-condenser column, CMO and full MESH alike
    //  (S-B3a2), until each combination refused below is built and tested.
    std::vector<scalar> refluxShare;
    if (operDict->found("refluxReturn"))
    {
        const std::string u = "DistillationColumn '" + dict->name() + "': `refluxReturn`";
        refluxShare.assign(N, 0.0);
        scalar sum = 0.0;
        for (const auto& e : operDict->lookupDictList("refluxReturn"))
        {
            const scalar sr = e->lookupScalar("stage");
            const scalar c = e->lookupScalar("share");
            const std::size_t st = static_cast<std::size_t>(sr);
            if (!(sr >= 1.0) || st > N || static_cast<scalar>(st) != sr)
                throw std::runtime_error(u + " names stage " + shareNum(sr)
                    + ", outside 1.." + std::to_string(N) + ".");
            if (st == N)
                throw std::runtime_error(u + " puts a share on stage " + std::to_string(N)
                    + ", the reboiler: the reflux is returned to a tray, never to the reboiler.");
            if (!(c >= 0.0 && c <= 1.0))
                throw std::runtime_error(u + ": a reflux share must lie in [0, 1]; stage "
                    + std::to_string(st) + " declares " + shareNum(c) + ".");
            refluxShare[st - 1] += c;
            sum += c;
        }
        if (!(std::abs(sum - 1.0) <= 1.0e-12))
            throw std::runtime_error(u + ": the reflux shares must sum to 1 (within 1e-12);"
                " they sum to " + shareNum(sum) + ".");
    }
    if (hasRefluxT && !refluxShare.empty())
        throw std::runtime_error("DistillationColumn '" + dict->name() + "': `refluxTemperature`"
            " (subcooled reflux) is not combined with `refluxReturn` shares yet: every receiving"
            " stage's energy row would read the reflux enthalpy (C603 S1 refuses it).");
    if (!refluxShare.empty() || feedSplit)
    {
        const std::string u = "DistillationColumn '" + dict->name() + "': reflux or feed shares"
            " (`refluxReturn`, a feed's `stages`)";
        auto refuse = [&](bool bad, const std::string& with) {
            if (bad) throw std::runtime_error(u + " are not combined with " + with
                + " yet (C587 S-B3: the plain total-condenser column, `model simultaneous;` or"
                  " `model fullMESH;`, specified by `refluxRatio` and `distillateRate`).");
        };
        refuse(partialCond, "a partial condenser");
        refuse(decant, "a decanter");
        refuse(specBoil, "`bottomsRate` / `boilupRatio`");
        refuse(nDraws > 0, "side draws");
        refuse(dict->found("reaction"), "a reaction");
        refuse(murphreeMesh, "a Murphree efficiency");
        refuse(twoLiq, "`liquidPhases two;`");
        refuse(operDict->found("hydraulics"), "a `hydraulics {}` block or column sizing (the dry"
               " stages carry no liquid; sizing reads the hydraulics' diameter)");
        std::size_t kTop = 0;
        if (!refluxShare.empty())
            while (kTop < N && !(refluxShare[kTop] > 0.0)) ++kTop;
        for (const auto& r : feedRecords)
        {
            std::vector<std::size_t> at;
            if (r.split.empty()) at.push_back(r.j);
            else for (const auto& sp : r.split) if (sp.second > 0.0) at.push_back(sp.first);
            for (std::size_t j : at)
                if (j < kTop)
                    throw std::runtime_error("DistillationColumn '" + dict->name() + "': feed '"
                        + r.name + "' enters stage " + std::to_string(j + 1) + ", above the"
                        " topmost reflux share (stage " + std::to_string(kTop + 1) + "): a feed"
                        " on a dry stage is refused (it would run up a stage with no liquid).");
        }
    }

    ColumnSpec s;
    s.refluxShare = refluxShare;  s.feedSplit = feedSplit;
    s.operDict = operDict;  s.fullMeshWord = fullMeshWord;  s.EmvMesh = EmvMesh;
    s.murphreeMesh = murphreeMesh;  s.multiFeed = multiFeed;
    s.feedDict = feedDict;  s.compDict = compDict;  s.P = P;  s.N = N;
    s.EmvStage.assign(N, EmvMesh);
    s.Pstage = Pstage;  s.hasPressureProfile = hasPressureProfile;   // C765 S1b (uniform unless declared)
    s.hasR = hasR;  s.hasD = hasD;  s.hasBr = hasBr;  s.hasBu = hasBu;  s.specBoil = specBoil;
    s.condenser = condenser;  s.decant = decant;  s.decSpec = decSpec;
    s.partialCond = partialCond;  s.murphreeTopIsDevice = murphreeTopIsDevice;
    s.hasRefluxT = hasRefluxT;  s.Treflux = Treflux;
    s.twoLiq = twoLiq;  s.R = R;  s.D = D;  s.Bspec = Bspec;  s.boilup = boilup;
    s.Ffeed = Ffeed;  s.feedLiq = feedLiq;  s.feedTmol = feedTmol;
    s.Udraw = Udraw;  s.Wdraw = Wdraw;  s.feedComp = feedComp;
    s.feedRecords = std::move(feedRecords);
    s.Tf = Tf;  s.NF = NF;  s.z = z;  s.nDraws = nDraws;
    s.exchange = columnStageExchange::read(dict, dict->lookupWordOrDefault(
        "model", operDict->lookupWordOrDefault("method", "WangHenke")));   // C1016
    return s;
}

//  The ONE parse of a `reaction {}` block; `packed` selects the packed-bed grammar (C715 R1a),
//  false is the column's, byte-for-byte as before.
static ColumnReaction readReactionImpl(const DictPtr& dict, const ThermoPackage& thermo,
                                       bool fullMeshWord, bool packed, const std::string& who0)
{
    const std::size_t n = thermo.n();
    sVector nu(n, 0.0);
    std::vector<std::size_t> rxStages;
    scalar Ka298 = 1.0, dHrxn = 0.0;               // K_a(T) = Ka298·exp(-dHrxn/R·(1/T − 1/298.15))
    KaForm kaForm = KaForm::vantHoff;
    std::shared_ptr<Formula> lnKaFormula;          // `equilibrium { lnKa "..."; }`
    scalar kaTmin = 0.0, kaTmax = 0.0;             // its declared validity (0 = none)
    bool   kinetic = false, adsorption = false;    // kinetic (rate) vs equilibrium mode
    //  `kinetics { model expression; }` (C233): the rate is a law WRITTEN in the
    //  case and read by the reaction factory; the column hands it T, P, x and
    //  the PACKAGE's activities a[i] = gamma_i x_i.
    bool   kineticExpr = false;
    std::unique_ptr<ReactionRate> exprLaw;
    scalar kfA = 0.0, kfEa = 0.0, krA = 0.0, krEa = 0.0, mCatPerStage = 0.0;
    sVector Kads(n, 0.0);                           // adsorption equilibrium constants
    sVector order(n, 0.0);                          // FORWARD order (kinetic mode only)
    const bool reactive = dict->found("reaction"); if (reactive) announceDeclaredHeatDivergence(*dict->subDict("reaction"), packed ? who0 : "DistillationColumn '" + dict->name() + "'");
    ReactionLocus locus = ReactionLocus::none;
    scalar bedCatalystMass = 0.0;
    if (reactive)
    {
        auto rx = dict->subDict("reaction");
        if (packed)
        {
            if (!rx->found("locus"))
                throw std::runtime_error(who0 + ": a packed-bed reaction declares WHERE it acts:"
                    " `locus liquid;` (a homogeneous law: the liquid film and the bulk liquid),"
                    " `locus bulk;` (the same liquid with the film taken as inert, exact as Ha -> 0)"
                    " or `locus catalyst;` (a solid, with the bed's `catalyst { mass <kg>; }`)."
                    "  There is no default.");
            //  ONE site per reaction record (C715 7b.3): a list, or a second key, is two bookkeepings.
            //  The liquid is one site; `film` and `bulk` are its two parts, joined by the film's fluxes.
            bool locusIsList = false;
            try { rx->lookupWordList("locus"); locusIsList = true; } catch (const std::exception&) {}
            if (rx->found("loci") || locusIsList)
                throw std::runtime_error(who0 + ": a reaction record has ONE `locus`: `liquid` (a"
                    " homogeneous law, resolved as film and bulk), `bulk` (the same with an inert film)"
                    " or `catalyst` (a solid); a reaction acting in the liquid and on a solid is two"
                    " records, each with its own law, never an excess-over-bulk form.");
            const std::string lw = rx->lookupWord("locus");
            if (lw == "bulk") locus = ReactionLocus::bulk;
            else if (lw == "catalyst") locus = ReactionLocus::catalyst;
            else if (lw == "film") locus = ReactionLocus::film;
            else if (lw == "liquid") locus = ReactionLocus::liquid;
            else
                throw std::runtime_error(who0 + ": " + registryRefusal::message("reaction locus",
                    lw, {"liquid", "bulk", "catalyst"}, "Accepted"));
            if (rx->found("kinetics") && rx->found("equilibrium"))
                throw std::runtime_error(who0 + ": the reaction declares BOTH `kinetics` (a rate)"
                    " and `equilibrium` (K_a): one transformation has one law.  Keep the rate"
                    " or the equilibrium, not both (one locus and one law per reaction record).");
            if (rx->found("kinetics") && rx->subDict("kinetics")->found("catalystMass"))
                throw std::runtime_error(who0 + ": `kinetics.catalystMass` is the column's key;"
                    " a packed bed carries its catalyst once, in the bed-level"
                    " `catalyst { mass <kg>; }`.");
            if (locus == ReactionLocus::catalyst)
            {
                if (!dict->found("catalyst"))
                    throw std::runtime_error(who0 + ": `locus catalyst;` needs the bed's"
                        " `catalyst { mass <kg>; }` block (beside `reaction`); none is assumed.");
                bedCatalystMass = dict->subDict("catalyst")->lookupScalar("mass", Dims::mass);
                if (!(bedCatalystMass > 0.0))
                    throw std::runtime_error(who0 + ": `catalyst.mass` must be > 0 kg.");
            }
            else if (dict->found("catalyst"))
                throw std::runtime_error(who0 + ": a bed-level `catalyst {}` block belongs to"
                    " `locus catalyst;`; this reaction acts in the " + lw
                    + ", so the block would be dead input.");
        }
        for (const auto& s : rx->lookupDictList("stoichiometry"))
            nu[thermo.indexOf(s->lookupWord("component"))] = s->lookupScalar("nu");
        scalar sumNu = 0.0; for (auto v : nu) sumNu += v;
        if (std::abs(sumNu) > 1.0e-9 && !fullMeshWord)
            throw std::runtime_error("DistillationColumn: a reaction with"
                " Sum nu != 0 (" + std::to_string(sumNu) + ") changes the"
                " internal molar flows, which `model simultaneous;` holds"
                " constant (constant molal overflow).  Declare `model"
                " fullMESH;`: its total rows carry the mole change"
                " (-Sum nu xi) and its energy rows price the heat of reaction"
                " on the elements datum.  Sum nu = 0 reactions (esterification)"
                " run under either model.");
        if (!packed)
        for (auto v : rx->lookupList("reactiveStages"))
            rxStages.push_back(static_cast<std::size_t>(v) - 1);
        if (rx->found("kinetics"))                 // KINETIC (rate-limited) reactive distillation
        {
            kinetic = true;
            auto kin = rx->subDict("kinetics");
            if (packed && locus != ReactionLocus::catalyst && (kin->found("forward")
                || (kin->found("model") && kin->lookupWord("model") != "expression")))
                throw std::runtime_error(who0 + ": the native kinetics words are per catalyst mass;"
                    " a `locus " + rx->lookupWord("locus") + ";` reaction writes `kinetics { model"
                    " expression; basis reactorVolume; ... }`.");
            //  A declared word the site dispatches on refuses a word it does
            //  not know (the 2026-09-07 rule): this was `== "adsorption"` with
            //  every other word -- a typo included -- silently running the
            //  pseudo-homogeneous law.
            const std::string kinModel =
                kin->lookupWordOrDefault("model", "pseudoHomogeneous");
            if (kinModel != "pseudoHomogeneous" && kinModel != "adsorption"
                && kinModel != "expression")
                throw std::runtime_error("DistillationColumn: "
                    + registryRefusal::message("reaction kinetics model", kinModel,
                        {"pseudoHomogeneous", "adsorption", "expression"}, "Accepted"));
            adsorption = (kinModel == "adsorption");
            kineticExpr = (kinModel == "expression");
            if (kineticExpr)
            {
                //  The law is read by the reaction FACTORY from a copy of the
                //  block that holds only what the law reads: `model` and
                //  `catalystMass` are the COLUMN's keys.
                const std::string who = packed ? who0 + " (kinetics model expression)"
                    : "DistillationColumn '" + dict->name() + "' (kinetics model expression)";
                if (kin->found("forward") || kin->found("reverse") || kin->found("adsorption"))
                    throw std::runtime_error(who + ": `forward`, `reverse` and"
                        " `adsorption` belong to the native kinetics words; an"
                        " expression law writes its own legs inside the law.");
                DictPtr rxCopy = rx->deepCopy();
                DictPtr kinCopy = rxCopy->subDict("kinetics");
                kinCopy->erase("model");
                kinCopy->erase("catalystMass");
                kinCopy->insert("type", std::string("expression"));
                RateOffer offer;
                offer.pressure      = true;
                offer.concentration = false;
                offer.concentrationBasis = "the column forms no concentration";
                offer.activities    = true;
                exprLaw = ReactionRate::New(rxCopy, thermo, who, offer);
                //  The law read the COPY; the keys it consumed are the
                //  factory's reader's, and are declared so here (its own key
                //  list already refuses a misspelt one by name).
                for (const auto& key : kin->keys())
                    if (key != "model" && key != "catalystMass")
                        kin->noteForeignBlock(key);
                if (packed)
                {
                    const std::string want = (locus == ReactionLocus::catalyst)
                        ? "catalystMass" : "reactorVolume";
                    if (exprLaw->declaredBasis() != want)
                        throw std::runtime_error(who + ": `locus " + rx->lookupWord("locus")
                            + ";` needs a law with `basis " + want + ";` (got `basis "
                            + exprLaw->declaredBasis() + ";`)"
                            + (locus == ReactionLocus::catalyst
                               ? ": a rate per reactor volume has no catalyst mass to multiply;"
                                 " declare the volume law with `locus liquid;`."
                               : ": a rate per catalyst mass acts on the bed's catalyst, which is"
                                 " `locus catalyst;`."));
                }
                else
                if (exprLaw->declaredBasis() != "catalystMass")
                    throw std::runtime_error(who + ": the column's kinetic stage"
                        " carries a CATALYST MASS (`catalystMass` on the"
                        " kinetics block), so the law must declare `basis"
                        " catalystMass;` -- a rate per reactor volume has no"
                        " volume on a stage to multiply.");
            }
            else {
            auto fwd = kin->subDict("forward"); kfA = fwd->lookupScalar("A"); kfEa = fwd->lookupScalar("Ea");
            auto rev = kin->subDict("reverse"); krA = rev->lookupScalar("A"); krEa = rev->lookupScalar("Ea");
            //  THE FORWARD ORDER HAS ONE HOME, and this reader had escaped it
            //  (found 2026-09-27, beside D06): the rate used |nu| as the
            //  exponent of every reactant without reading `order` at all --
            //  a sixth reader of the decision §5 says has one home.  It now
            //  goes through Reaction::forwardOrder like the CSTR, the PFR, the
            //  batch reactor, the dynamic CSTR and RateLaw: a declared order is
            //  honoured, a reactant with none REFUSES by name.  The REVERSE leg
            //  stays mass-action on the products (nu > 0), the order detailed
            //  balance fixes.  The equilibrium mode reads no order.
            for (const auto& s : rx->lookupDictList("stoichiometry"))
            {
                const std::string c = s->lookupWord("component");
                const std::size_t i = thermo.indexOf(c);
                order[i] = Reaction::forwardOrder(*s, nu[i], c,
                    "DistillationColumn (kinetic reaction)");
            }
            if (adsorption)
            {
                std::vector<bool> declaredK(n, false);
                for (const auto& a : kin->lookupDictList("adsorption"))
                {
                    const std::size_t i = thermo.indexOf(a->lookupWord("component"));
                    Kads[i] = a->lookupScalar("K");
                    declaredK[i] = true;
                }
                //  An UNDECLARED K on a species that is IN the rate law makes
                //  its adsorbed activity a'_i = K_i a_i / M_i identically zero
                //  and switches a whole leg of the rate off -- the forward leg
                //  for a reactant, the reverse leg for a product.  Until D06
                //  (2026-09-27) the product case was worse still: the reverse
                //  leg skipped a zero activity and priced the product at unit
                //  activity.  Either way it is a number nobody declared, so a
                //  reacting species without its K refuses.  (An explicit
                //  `K 0;` is a claim and is honoured; an INERT species with no
                //  K adsorbs nothing, which is what its absence says.)
                for (std::size_t i = 0; i < n; ++i)
                    if (nu[i] != 0.0 && !declaredK[i])
                        throw std::runtime_error("DistillationColumn: the"
                            " `adsorption` kinetics give every species in the"
                            " rate law an adsorbed activity a'_i = K_i a_i / M_i,"
                            " and '" + thermo.comp(i).name() + "' (nu = "
                            + std::to_string(nu[i]) + ") declares no K in"
                            " `kinetics.adsorption`.\n"
                            "    Without it a'_i is zero and the "
                            + std::string(nu[i] < 0.0 ? "FORWARD" : "REVERSE")
                            + " leg of the rate vanishes -- a number nobody"
                            " declared.\n"
                            "    REMEDY: add `{ component " + thermo.comp(i).name()
                            + "; K <value>; }` to `kinetics.adsorption`"
                            " (an explicit `K 0;` is honoured as a claim).");
            }
            }   // native words
            if (!packed)
            {
            const scalar mCatTot = kin->lookupScalar("catalystMass", Dims::mass);   // kg total
            mCatPerStage = (!rxStages.empty()) ? mCatTot * 1000.0 / rxStages.size() : 0.0;  // g/stage
            }
        }
        else                                       // EQUILIBRIUM reactive distillation
        {
            auto eq = rx->subDict("equilibrium");
            const int nForms = (eq->found("Ka298") ? 1 : 0) + (eq->found("Ka") ? 1 : 0)
                             + (eq->found("fromRecords") ? 1 : 0)
                             + (eq->found("lnKa") ? 1 : 0);
            if (nForms != 1)
                throw std::runtime_error("DistillationColumn '" + dict->name()
                    + "': `reaction.equilibrium` declares its K_a(T) in EXACTLY"
                    " ONE form: `Ka298` (+ `dHrxn`), `Ka`, `fromRecords;` or"
                    " `lnKa \"<formula>\";` (+ `parameters {}`); found "
                    + std::to_string(nForms) + ".");
            if (eq->found("Ka298"))                // van't Hoff form
            { Ka298 = eq->lookupScalar("Ka298"); dHrxn = eq->lookupScalarOrDefault("dHrxn", 0.0); }
            else if (eq->found("Ka"))              // constant K_a
            { Ka298 = eq->lookupScalar("Ka"); dHrxn = 0.0; }
            else if (eq->found("fromRecords"))
                kaForm = KaForm::records;
            else
            {
                kaForm = KaForm::formula;
                //  ln K_a(T) WRITTEN in the case (the C67 rule): dimensionless,
                //  T the only state symbol, every parameter with its unit.
                const std::string text = eq->lookupWord("lnKa");
                std::vector<std::string> known = { "T" };
                std::vector<std::pair<std::string, std::pair<scalar, Dimensions>>> prm;
                if (eq->found("parameters"))
                {
                    auto pd = eq->subDict("parameters");
                    for (const auto& key : pd->keys())
                    {
                        if (!pd->hasDimensions(key))
                            throw std::runtime_error("DistillationColumn: lnKa"
                                " parameter `" + key + "` carries no unit"
                                " (write `-` for a pure number).");
                        prm.push_back({key, {pd->lookupScalar(key), pd->dimensionsOf(key)}});
                        known.push_back(key);
                    }
                }
                Formula::Resolver resolve = [&](const std::string& id)
                    -> std::optional<Formula::Symbol>
                {
                    Formula::Symbol sy;
                    if (id == "T") { sy.slot = 0; sy.dims = Dims::temperature; return sy; }
                    for (const auto& pr : prm)
                        if (pr.first == id)
                        { sy.constant = true; sy.value = pr.second.first;
                          sy.dims = pr.second.second; return sy; }
                    return std::nullopt;
                };
                Formula::TableResolver noTables =
                    [](const std::string&) -> std::shared_ptr<const Formula::Table>
                    { return nullptr; };
                lnKaFormula = std::make_shared<Formula>(Formula::compile(
                    text, resolve, noTables,
                    "DistillationColumn '" + dict->name() + "' reaction.equilibrium.lnKa",
                    known));
                if (lnKaFormula->dims() != Dims::dimensionless)
                    throw std::runtime_error("DistillationColumn: `lnKa` must be"
                        " dimensionless (it is the logarithm of an activity"
                        " quotient); write the temperature as `T / Kelvin` with"
                        " `Kelvin 1 K;` among the parameters.");
                if (eq->found("validity"))
                {
                    auto vd = eq->subDict("validity");
                    kaTmin = vd->lookupScalar("Tmin", Dims::temperature);
                    kaTmax = vd->lookupScalar("Tmax", Dims::temperature);
                }
            }
        }
    }

    ColumnReaction r;
    r.reactive = reactive;  r.nu = nu;  r.rxStages = rxStages;
    r.Ka298 = Ka298;  r.dHrxn = dHrxn;  r.kaForm = kaForm;  r.lnKaFormula = lnKaFormula;
    r.kaTmin = kaTmin;  r.kaTmax = kaTmax;
    r.kinetic = kinetic;  r.adsorption = adsorption;  r.kineticExpr = kineticExpr;
    r.exprLaw = std::move(exprLaw);
    r.kfA = kfA;  r.kfEa = kfEa;  r.krA = krA;  r.krEa = krEa;  r.mCatPerStage = mCatPerStage;
    r.Kads = Kads;  r.order = order;
    r.locus = locus;  r.bedCatalystMass = bedCatalystMass;
    return r;
}

ColumnReaction readColumnReaction(const DictPtr& dict, const ThermoPackage& thermo,
                                  bool fullMeshWord)
{
    return readReactionImpl(dict, thermo, fullMeshWord, false, "");
}

ColumnReaction readPackedReaction(const DictPtr& dict, const ThermoPackage& thermo,
                                  const std::string& who)
{
    return readReactionImpl(dict, thermo, true, true, who);
}

//  C765 S1b (one home since S2y: the fullMESH/simultaneous reader and the trayed total-reflux
//  march both call it).
sVector readPressureProfile(const DictPtr& dict, const DictPtr& operDict, std::size_t N,
                            bool partialCond, scalar P, bool& hasPressureProfile)
{
    sVector Pstage(N, P);
    hasPressureProfile = false;
    if (operDict->found("pressureProfile"))
    {
        const std::string who = "DistillationColumn '" + dict->name() + "': `pressureProfile`: ";
        hasPressureProfile = true;
        if (!operDict->found("P"))
            throw std::runtime_error(who + "`operation.P` is REQUIRED with a profile (it is the"
                " pressure of stage 1; without it the top would fall back to the feed's pressure).");
        const DictPtr pp = operDict->subDict("pressureProfile");
        for (const auto& k : pp->keys())
            if (k != "model" && k != "trayDrop" && k != "bottom")
                throw std::runtime_error(who + "`" + k + "` is not a key the profile reads"
                    " (model, trayDrop, bottom); there is no condenserDrop or reboilerDrop: no"
                    " source gives either, the distillate leaves at the pressure of stage 1.");
        if (!pp->found("model"))
            throw std::runtime_error(who + "`model` is required (`linear`; `hydraulic` is not built yet).");
        const std::string pm = pp->lookupWord("model");
        if (pm == "hydraulic")
            throw std::runtime_error(who + "`model hydraulic;` (the pressure from the tray hydraulics)"
                " is not built yet (C765 S3); declare `model linear;` with `trayDrop` or `bottom`.");
        if (pm != "linear")
            throw std::runtime_error(who + "`model` must be `linear` (or `hydraulic`, not built yet), got '" + pm + "'.");
        const bool hasDrop = pp->found("trayDrop"), hasBot = pp->found("bottom");
        if (hasDrop == hasBot)
            throw std::runtime_error(who + (hasDrop
                ? "both `trayDrop` and `bottom` are declared; they are ONE choice, keep one."
                : "`model linear;` takes exactly one of `trayDrop` or `bottom`; neither is declared."));
        const std::size_t jT0 = partialCond ? 1 : 0;      // 0-based first tray
        if (N < jT0 + 2)
            throw std::runtime_error(who + "needs at least one tray above the reboiler (nStages "
                + std::to_string(N) + ").");
        const std::size_t nDrops = N - 1 - jT0;
        scalar drop = 0.0, bottom = 0.0;
        if (hasDrop)
        {
            drop = pp->lookupScalar("trayDrop", Dims::pressure);
            if (!(drop >= 0.0))
                throw std::runtime_error(who + "`trayDrop` must be >= 0 (0 is the uniform column), got "
                    + std::to_string(drop) + " Pa.");
        }
        else
        {
            bottom = pp->lookupScalar("bottom", Dims::pressure);
            if (!(bottom > P))
                throw std::runtime_error(who + "`bottom` (" + std::to_string(bottom * 1.0e-3)
                    + " kPa) must be GREATER than `operation.P` (" + std::to_string(P * 1.0e-3)
                    + " kPa); pressure rises down a column.  A flat column is `trayDrop 0;`.");
            drop = (bottom - P) / static_cast<scalar>(nDrops);
        }
        for (std::size_t k = jT0 + 1; k < N; ++k)
            Pstage[k] = P + static_cast<scalar>(k - jT0) * drop;
        if (hasBot) Pstage[N - 1] = bottom;
    }
    return Pstage;
}

void refusePressureProfile(const DictPtr& dict, const std::string& method)
{
    const DictPtr operDict = dict->subDict("operation");
    if (!operDict->found("pressureProfile")) return;
    const std::string who = "DistillationColumn '" + dict->name() + "': `pressureProfile`: ";
    const bool mesh = (method == "fullMESH" || method == "MESH" || method == "NaphtaliSandholm"
                       || method == "simultaneous");
    //  C765 S2y: the TRAYED total-reflux march reads `linear` (bubble, K and densities at each
    //  stage's own pressure).  The packed bed computes its own profile and stays refused.
    const bool trayedTotalReflux = (method == "totalReflux" && !operDict->found("packing"));
    if (trayedTotalReflux)
    {
        if (operDict->found("efficiency"))
            throw std::runtime_error(who + "is refused beside a computed `efficiency {}` on the"
                " total-reflux march until the hydraulic pressure slice (C765 S3): the efficiency"
                " kernel and the flood approach rate every tray at one pressure.  Declare"
                " `murphreeEfficiency <E>;` or remove the block.");
        return;
    }
    if (!mesh)
        throw std::runtime_error(who + "is read only by `model fullMESH;` and `model simultaneous;`"
            " (C765 S1b); this column runs `model " + method + ";`"
            + (method == "WangHenke" ? std::string(", which reads one pressure until its slice (S5)")
               : (method == "totalReflux" || method == "rateBased")
                   ? std::string(", which prices its own pressure (the packed bed computes its profile)")
                   : std::string(""))
            + ".  Select the full MESH, or remove the block.");
    if (dict->found("reaction"))
        throw std::runtime_error(who + "is refused on a column with `reaction {}` (reactive or kinetic):"
            " the equilibrium constant is a function of T alone and the rate takes no stage, so a"
            " per-stage pressure would reach only the K values and leave the reaction rows at one"
            " pressure.  Remove the block.");
    if (operDict->found("efficiency") || operDict->found("hydraulics"))
        throw std::runtime_error(who + "is refused beside a computed `efficiency {}` or `hydraulics {}`"
            " until the hydraulic pressure slice (C765 S3): those blocks rate every tray at one"
            " pressure, so the profile and the trays would disagree.  Use `murphreeEfficiency <E>;`"
            " or remove the block.");
}

void refuseDeclaredColumnKeys(const DictPtr& dict, const ThermoPackage& thermo,
                              const ColumnSpec& spec)
{
    const DictPtr& operDict = spec.operDict;
    //  The Newton: ONE home for the choice (operation `newton`, solverDict `lineSearch`).
    std::string newtonWord = operDict->lookupWordOrDefault("newton", "bounded");
    if (newtonWord != "bounded" && newtonWord != "legacy")
        throw std::runtime_error("DistillationColumn(simultaneous): operation"
            " `newton` must be `bounded` (default) or `legacy`, got '"
            + newtonWord + "'");
    if (dict->found("lineSearch"))
    {
        if (operDict->found("newton"))
            throw std::runtime_error("DistillationColumn(simultaneous): both"
                " operation `newton " + newtonWord + ";` and solverDict"
                " `lineSearch " + dict->lookupWord("lineSearch") + ";` are"
                " declared.  They are ONE choice (armijo = newton bounded,"
                " none = newton legacy): declare it once.");
        const std::string ls = dict->lookupWord("lineSearch");
        if (ls != "armijo" && ls != "none")
            throw std::runtime_error("DistillationColumn(simultaneous): solverDict"
                " `lineSearch` must be `armijo` (default) or `none` (the legacy"
                " Newton), got '" + ls + "'");
        newtonWord = (ls == "none") ? "legacy" : "bounded";
    }
    const bool meshBoxed = (newtonWord != "legacy");

    const std::string seedWord = operDict->lookupWordOrDefault("seed", "default");
    if (seedWord != "default" && seedWord != "thermodynamic")
        throw std::runtime_error("DistillationColumn '" + dict->name() + "': operation"
            " `seed` must be `default` or `thermodynamic`, got '" + seedWord + "'.");

    if (meshBoxed && (dict->found("maxStepT") || dict->found("maxStepX")))
    {
        const scalar mT = dict->found("maxStepT")
            ? dict->lookupScalar("maxStepT")
            : std::numeric_limits<scalar>::infinity();
        const scalar mX = dict->found("maxStepX")
            ? dict->lookupScalar("maxStepX")
            : std::numeric_limits<scalar>::infinity();
        if (!(mT > 0.0))
            throw std::runtime_error("DistillationColumn(simultaneous):"
                " solverDict `maxStepT` must be > 0 K, got "
                + std::to_string(mT));
        if (!(mX > 0.0))
            throw std::runtime_error("DistillationColumn(simultaneous):"
                " solverDict `maxStepX` must be > 0, got "
                + std::to_string(mX));
    }
    if (!meshBoxed && (dict->found("maxStepT") || dict->found("maxStepX")))
        throw std::runtime_error("DistillationColumn(simultaneous): solverDict"
            " maxStepT / maxStepX cap the bounded Newton's step and are not"
            " read by the legacy Newton (`newton legacy;` / `lineSearch none;`);"
            " a declared cap nothing reads is refused.");

    const std::string jacWord = dict->lookupWordOrDefault("jacobian", "auto");
    if (jacWord != "auto" && jacWord != "fd" && jacWord != "analytic")
        throw std::runtime_error("DistillationColumn(simultaneous): solverDict"
            " `jacobian` must be auto, fd or analytic, got '" + jacWord + "'");

    //  The pseudoTransient block: its keys and ranges, then the non-reactive restriction.
    if (dict->found("pseudoTransient"))
    {
        DictPtr pd = dict->subDict("pseudoTransient");
        static const char* const known[] = {"Co0", "maxCo", "growthMax", "serExponent",
            "nOuterCorrectors", "maxSteps", "handOffTol", "acceptRatio", "maxRejected"};
        for (const auto& k : pd->keys())
        {
            bool ok = false;
            for (const char* kk : known) ok = ok || k == kk;
            if (!ok)
                throw std::runtime_error("DistillationColumn '" + dict->name()
                    + "': pseudoTransient { " + k + " } is not a key the column reads"
                      " (Co0, maxCo, growthMax, serExponent, nOuterCorrectors,"
                      " maxSteps, handOffTol, acceptRatio, maxRejected)");
        }
        const struct { const char* key; scalar lo; } ranges[] = {
            {"Co0", 0.0}, {"maxCo", 0.0}, {"growthMax", 1.0}, {"serExponent", 0.0},
            {"nOuterCorrectors", 0.0}, {"maxSteps", 0.0}, {"handOffTol", 0.0},
            {"acceptRatio", 0.0}, {"maxRejected", -1.0}};
        for (const auto& r : ranges)
            if (pd->found(r.key))
            {
                const scalar v = pd->lookupScalar(r.key);
                if (!(v > r.lo))
                    throw std::runtime_error("DistillationColumn '" + dict->name()
                        + "': pseudoTransient { " + r.key + " } must be > " + std::to_string(r.lo)
                        + ", got " + std::to_string(v));
            }
        if (spec.rx.reactive)
            throw std::runtime_error("DistillationColumn '" + dict->name()
                + "': pseudoTransient is wired for the non-reactive CMO simultaneous MESH"
                  " only (P1); it is refused on a reactive column");
    }

    if (spec.twoLiq && (spec.rx.reactive || thermo.hasReactiveEquilibrium()))
        throw std::runtime_error("DistillationColumn '" + dict->name() + "': `liquidPhases two;` is not"
            " combined with a reacting column (the reactive equilibrium rows of a split stage are not built).");
}

}   // namespace columnInternal
}   // namespace Choupo
