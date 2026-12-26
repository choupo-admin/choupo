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
Description
    The rate-based packed segment, `model rateBased;` (slice B1 of DEV.md
    4c C329 part 2).  The equations, their count and the structure are in
    RateBasedSegment.H; the derivation is the Theory Guide's section "The
    rate-based packed segment" (\label{sec:rateBasedSegment}).  This file
    reads the case, hands the package's surfaces and the packing model's films
    to the kernel (RateBasedKernel.H: the rows, the seed and the solve), and
    reports.
\*---------------------------------------------------------------------------*/

#include "DistillationColumn.H"
#include "thermo/PropertyDomainError.H"
#include "RateBasedSegment.H"
#include "TransferUnits.H"
#include "RateBasedKernel.H"
#include "PackingRBF.H"
#include "PackingDelft.H"
#include "PackingBS.H"
#include "PackingOnda.H"
#include "TrayHydraulics.H"
#include "core/Constants.H"
#include "core/PropertySourceLog.H"
#include "core/RegistryRefusal.H"
#include "result/ClosureVariable.H"
#include "thermo/LiquidPropertyDoor.H"
#include "thermo/SaturationCurves.H"
#include "thermo/activityCoefficient/ActivityModel.H"
#include "thermo/equationOfState/EquationOfState.H"
#include "ColumnTypedProperties.H"
#include "ColumnInternal.H"      // the ONE resolve-and-price home of a column's feed

#include <algorithm>
#include <cmath>
#include <functional>
#include <iomanip>
#include <iostream>
#include <limits>
#include <map>
#include <sstream>
#include <stdexcept>
#include <string>
#include <utility>
#include <vector>

namespace Choupo {

using rateBased::Mid;
using rateBased::SegmentCoefficients;

namespace {

//  ---- A FEED AND TWO PRODUCTS (C677 D1): what the case declares ---------
//  One feed at a height, one specification at each end.
struct ProductSpec
{
    enum class Bottom { fromDistillate, bottomsRate, boilupRatio, fFactor };
    bool   byReflux = true;              // the top: `refluxRatio`, else `distillateRate`
    scalar R = 0.0, D = 0.0;             // [-], [kmol/s]
    Bottom bottom = Bottom::fromDistillate;
    scalar bottomValue = 0.0;            // kmol/s, [-] or (m/s)(kg/m3)^0.5
    scalar Treflux = 0.0;                // K; 0 = the bubble point
    scalar height = 0.0;                 // m of the feed, from the TOP of the bed
    std::string feed;                    // the wired stream's name
    scalar F = 0.0, T = 0.0, P = 0.0;    // kmol/s, K, Pa
    sVector z;
    columnInternal::FeedThermalState state;
    //  Its two parts, each at the feed's own T and P.
    scalar FL = 0.0, FV = 0.0;           // kmol/s
    sVector x, y;
};

const char* const acceptedPairs =
    "one specification at each end: (`refluxRatio`, `distillateRate`), (`refluxRatio`,"
    " `bottomsRate`), (`refluxRatio`, `boilupRatio`), (`refluxRatio`, `fFactor`),"
    " (`distillateRate`, `boilupRatio`) or (`distillateRate`, `fFactor`), where `fFactor` is"
    " the reboiler vapour on the tower area";

ProductSpec readProducts(const DictPtr& dict, const DictPtr& operDict,
                         const ThermoPackage& thermo, const std::string& who,
                         scalar Hbed, bool limitMode)
{
    ProductSpec s;
    //  ---- the wire and its height -----------------------------------------
    if (dict->found("inputStreams") && dict->lookupDictList("inputStreams").size() > 1)
        throw std::runtime_error(who + "more than one stream is wired to the column; the rate-based"
            " bed takes ONE feed.  Mix the feeds upstream (`mixer`), or select `model fullMESH;`.");
    auto fd = dict->subDict("feed");
    s.feed = fd->lookupWordOrDefault("streamName", "the feed");
    const std::string grammar = "`feeds ( { stream " + s.feed + "; height <m>; } );`";
    if (!operDict->found("feeds"))
        throw std::runtime_error(who + "the feed '" + s.feed + "' has no place in the bed: declare "
            + grammar + " in operation {}, the height measured from the TOP of the packing.");
    const auto list = operDict->lookupDictList("feeds");
    if (list.size() != 1)
        throw std::runtime_error(who + "`feeds` lists " + std::to_string(list.size())
            + " entries; the rate-based bed takes ONE feed, " + grammar + ".");
    const auto& fe = list.front();
    if (fe->lookupWord("stream") != s.feed)
        throw std::runtime_error(who + "`feeds` names the stream '" + fe->lookupWord("stream")
            + "', and the stream wired to the column is '" + s.feed + "'.");
    for (const char* k : {"stage", "stages", "quality"})
        if (fe->found(k))
            throw std::runtime_error(who + "the feed entry declares `" + k + "`: "
                + (std::string(k) == "quality"
                    ? "a feed's thermal state is the stream's own (its T, P and composition)."
                    : "a packed bed has no stages.") + "  Declare " + grammar + ".");
    s.height = fe->lookupScalar("height", Dims::length);
    if (!(s.height > 0.0 && s.height < Hbed))
        throw std::runtime_error(who + "the feed's `height` " + std::to_string(s.height)
            + " m is not inside the bed (0 to " + std::to_string(Hbed) + " m from the top of the"
              " packing).  A feed above the packing joins the reflux and one below it the reboiler;"
              " neither is built.");

    //  ---- the two specifications ------------------------------------------
    const bool hasR = operDict->found("refluxRatio"), hasD = operDict->found("distillateRate"),
               hasB = operDict->found("bottomsRate"), hasU = operDict->found("boilupRatio"),
               hasF = operDict->found("fFactor");
    const int below = int(hasB) + int(hasU) + int(hasF);
    const bool ok = (hasR && hasD && below == 0) || (hasR != hasD && below == 1 && !(hasD && hasB));
    if (!ok)
    {
        std::string found;
        for (const char* k : {"refluxRatio", "distillateRate", "bottomsRate", "boilupRatio", "fFactor"})
            if (operDict->found(k)) found += std::string(" ") + k;
        throw std::runtime_error(who + "a column with a feed takes " + acceptedPairs + ".  Found:"
            + (found.empty() ? std::string(" none") : found) + "."
            + (hasD && hasB ? "  `distillateRate` and `bottomsRate` say the same thing twice: their sum is"
                              " the feed, and the column is left without a second specification." : ""));
    }
    auto positive = [&](const char* k, scalar v)
    {
        if (!(v > 0.0) || !std::isfinite(v))
            throw std::runtime_error(who + "`" + k + "` must be positive; read " + std::to_string(v) + ".");
        return v;
    };
    s.byReflux = hasR;
    if (hasR) s.R = positive("refluxRatio", operDict->lookupScalar("refluxRatio"));
    if (hasD) s.D = positive("distillateRate", operDict->lookupScalar("distillateRate", Dims::molarFlow));
    if (hasB) { s.bottom = ProductSpec::Bottom::bottomsRate;
                s.bottomValue = positive("bottomsRate", operDict->lookupScalar("bottomsRate", Dims::molarFlow)); }
    if (hasU) { s.bottom = ProductSpec::Bottom::boilupRatio;
                s.bottomValue = positive("boilupRatio", operDict->lookupScalar("boilupRatio")); }
    if (hasF) { s.bottom = ProductSpec::Bottom::fFactor;
                s.bottomValue = positive("fFactor", operDict->lookupScalar("fFactor")); }
    if (operDict->found("refluxTemperature"))
        s.Treflux = positive("refluxTemperature",
                             operDict->lookupScalar("refluxTemperature", Dims::temperature));

    //  ---- the stream, at its own state ------------------------------------
    const std::size_t n = thermo.n();
    s.F = positive("F", fd->lookupScalar("F", Dims::molarFlow));
    s.T = fd->lookupScalar("T", Dims::temperature);
    s.P = fd->lookupScalar("P", Dims::pressure);
    s.z.assign(n, 0.0);
    auto comp = dict->subDict("composition");
    scalar sum = 0.0;
    for (const auto& key : comp->keys())
    { const std::size_t i = thermo.indexOf(key); s.z[i] = comp->lookupScalar(key); sum += s.z[i]; }
    for (auto& v : s.z) v /= sum;
    for (std::size_t i = 0; i < n; ++i)
        if (!(s.z[i] > 0.0))
            throw std::runtime_error(who + "the feed '" + s.feed + "' has no " + thermo.comp(i).name()
                + ": the bed separates a BINARY and needs both components in its feed.");
    s.state = columnInternal::resolveFeedThermalState(fd, s.T, s.P, s.z, thermo, dict->name());
    if (s.state.split)
    {
        if (s.state.split->liquidLiquid || s.state.split->threePhase)
            throw std::runtime_error(who + "the feed '" + s.feed + "' splits into two liquids; the bed's"
                " liquid film is written for one.");
        s.FV = s.F * s.state.split->V_over_F;
        s.x = s.state.split->x; s.y = s.state.split->y;
    }
    else
    {
        if (s.state.vf != 0.0 && s.state.vf != 1.0)
            throw std::runtime_error(who + "the feed '" + s.feed + "' carries a vapour fraction of "
                + std::to_string(s.state.vf) + " and no resolved split (" + s.state.origin + ").");
        s.FV = s.F * s.state.vf;
        s.x = s.y = s.z;
    }
    s.FL = s.F - s.FV;

    //  THE LIMIT HAS NO ENERGY ROW: each bulk sits at its saturation
    //  temperature, so a feed that is not saturated could not be honoured.
    if (limitMode)
    {
        const scalar tolK = 0.5;
        scalar Tsat = 0.0;
        if (!s.state.split)
        {
            if (s.FV > 0.0) Tsat = DewPoint::compute(thermo, s.z, s.P, s.T).T;
            else Tsat = bubbleT(thermo, s.z, s.P, s.T);
        }
        if (s.state.split || std::abs(s.T - Tsat) > tolK)
        {
            std::ostringstream o;
            o << who << "`limit transferUnits;` takes a feed that is a SATURATED liquid or a SATURATED"
                 " vapour (no energy balance is solved in the limit); '" << s.feed << "' is "
              << (s.state.split ? std::string("two-phase")
                  : (s.FV > 0.0 ? std::string("a vapour ") : std::string("a liquid ")))
              << (s.state.split ? std::string() : std::to_string(std::abs(s.T - Tsat)) + " K from its saturation"
                  " temperature " + std::to_string(Tsat) + " K at its own pressure")
              << ".  Put the stream at saturation, or remove `limit`.";
            throw std::runtime_error(o.str());
        }
    }
    return s;
}

//  THE TRAFFIC OF CONSTANT MOLAR OVERFLOW that the two specifications give
//  [kmol/s]: the start of the solve, and the refusal of a pair that asks for
//  a product the feed cannot make.  `vF` is the boil-up of a declared fFactor.
struct Traffic { scalar d, b, vTop, lTop, vBottom, lBottom; };

Traffic constantOverflow(const ProductSpec& s, scalar vF, const std::string& who)
{
    Traffic t{};
    const scalar B = s.bottomValue;
    switch (s.bottom)
    {
        case ProductSpec::Bottom::fromDistillate: t.d = s.D; t.vTop = (s.R + 1.0) * t.d; break;
        case ProductSpec::Bottom::bottomsRate:    t.d = s.F - B; t.vTop = (s.R + 1.0) * t.d; break;
        case ProductSpec::Bottom::boilupRatio:
            t.d = s.byReflux ? s.F - ((s.R + 1.0) * s.F - s.FV) / (B + s.R + 1.0) : s.D;
            t.vTop = B * (s.F - t.d) + s.FV; break;
        case ProductSpec::Bottom::fFactor:
            t.vTop = vF + s.FV; t.d = s.byReflux ? t.vTop / (s.R + 1.0) : s.D; break;
    }
    t.b = s.F - t.d;
    t.lTop = t.vTop - t.d; t.vBottom = t.vTop - s.FV; t.lBottom = t.lTop + s.FL;
    if (!(t.d > 0.0 && t.b > 0.0 && t.lTop > 0.0 && t.vBottom > 0.0))
    {
        std::ostringstream o;
        o << who << "the two specifications ask for a column that cannot run: at constant overflow the feed '"
          << s.feed << "' of " << s.F * 3600.0 << " kmol/h would give a distillate of " << t.d * 3600.0
          << ", a bottoms of " << t.b * 3600.0 << ", a reflux of " << t.lTop * 3600.0 << " and a boil-up of "
          << t.vBottom * 3600.0 << " kmol/h, and each must be positive.";
        throw std::runtime_error(o.str());
    }
    return t;
}

//  A point of a section's COMPUTED operating line: the liquid and the vapour
//  that pass each other at a face, and its pressure.
struct OperatingPoint { scalar x, y, P; };

//  Ideal stages of a section, stepped (McCabe and Thiele) between the
//  equilibrium curve and the computed operating line, given from the bottom
//  face up: from y_bottom each stage goes to y*(x) and back to the line.  The
//  last one counts as the fraction of its step that reaches y_top.
scalar idealStages(const std::vector<OperatingPoint>& op,
                   const std::function<scalar(scalar x, scalar P)>& ystar)
{
    scalar y = op.front().y, stages = 0.0;
    const scalar yTop = op.back().y;
    std::size_t i = 0;
    for (int it = 0; it < 1000; ++it)
    {
        while (i + 2 < op.size() && op[i + 1].y < y) ++i;
        const OperatingPoint& a = op[i];
        const OperatingPoint& b = op[i + 1];
        const scalar f  = (y - a.y) / (b.y - a.y);
        const scalar yn = ystar(a.x + f * (b.x - a.x), a.P + f * (b.P - a.P));
        if (!(yn > y)) break;
        if (yn >= yTop) return stages + (yTop - y) / (yn - y);
        y = yn; stages += 1.0;
    }
    return std::numeric_limits<scalar>::quiet_NaN();
}

//  HETP of straight operating and equilibrium lines (Theory Guide).
scalar hetpOf(scalar HOG, scalar lambda)
{
    return std::abs(lambda - 1.0) < 1.0e-6 ? HOG : HOG * std::log(lambda) / (lambda - 1.0);
}

} // namespace

// ===========================================================================
//   `model rateBased;` -- see RateBasedSegment.H for the model.
// ===========================================================================
int DistillationColumn::solveRateBased(const DictPtr& dict,
                                       const ThermoPackage& thermo,
                                       int verbosity)
{
    auto operDict = dict->subDict("operation");
    const std::string unit = dict->name();
    const std::size_t n = thermo.n();
    const std::string who = "DistillationColumn '" + unit + "' (model rateBased): ";

    //  ---- WHAT THE COLUMN IS: total reflux, or a feed and two products -----
    //  A WIRED feed reaches the unit as `feed {}` (and `inputStreams`).  A key
    //  `feed F1;` TYPED in the unit does not: the flowsheet reader strips it
    //  from every unit (flowsheet/UnitInputs.cpp), so it cannot be refused here.
    const bool atTotalReflux = operDict->found("totalReflux");
    const bool wired = dict->found("feed") || dict->found("inputStreams");
    if (dict->found("reaction"))
        throw std::runtime_error(who + "`reaction` -- no reaction is solved on the rate-based"
            " segments.  Select `model fullMESH;` for a reactive column on equilibrium stages.");
    for (const char* k : {"sideDraws", "distillateRecovery"})
        if (operDict->found(k))
            throw std::runtime_error(who + "`" + k + "` is not built on the rate-based segments."
                "  Remove the key, or select `model fullMESH;` for equilibrium stages.");
    for (const char* k : {"feedStage", "feedQuality"})
        if (operDict->found(k))
            throw std::runtime_error(who + "`" + k + "` belongs to a column of stages: a packed bed"
                " takes its feed at a height, `feeds ( { stream <name>; height <m>; } );`, and the"
                " feed's thermal state from the stream.");
    if (atTotalReflux && wired)
        throw std::runtime_error(who + "a feed is wired to a column that declares `totalReflux {}`: at"
            " total reflux a column has no feed and no product.  Remove the wire, or remove"
            " `totalReflux {}` and declare `feeds ( { stream <name>; height <m>; } );` and "
            + acceptedPairs + ".");
    if (atTotalReflux)
        for (const char* k : {"feeds", "refluxRatio", "distillateRate", "bottomsRate", "boilupRatio",
                              "refluxTemperature", "fFactor"})
            if (operDict->found(k))
                throw std::runtime_error(who + "`" + k + "` beside `totalReflux {}`: total reflux has no"
                    " feed, no product and no reflux ratio to choose (it is closed by `totalReflux {"
                    " fFactor; specifiedAt reboiler; composition {} }`).  Remove the key, or remove"
                    " `totalReflux {}` and wire a feed.");
    if (!atTotalReflux && !wired)
        throw std::runtime_error(who + "no feed is wired to the column and no `totalReflux {}` is"
            " declared.  Wire a stream (`in <name>;`) and declare `feeds ( { stream <name>; height"
            " <m>; } );` with " + acceptedPairs + "; or declare `totalReflux { fFactor; specifiedAt"
            " reboiler; composition {} }`.");
    for (const char* k : {"nStages", "murphreeEfficiency", "efficiency", "hydraulics"})
        if (operDict->found(k))
            throw std::runtime_error(who + "`" + k + "` belongs to a TRAY column;"
                " rate-based trays are slice B2.  This slice is a packed bed,"
                " declared by `packing {}` alone (the tray efficiency from the"
                " internals is `model totalReflux;` with `efficiency {}`).");
    if (!operDict->found("packing"))
        throw std::runtime_error(who + "no `packing {}` block.  This slice is a"
            " packed bed: declare the packing (diameter, height, specificArea,"
            " voidFraction, corrugationAngle and the geometry its model reads),"
            " as `model totalReflux;` reads it.");
    if (n != 2)
        throw std::runtime_error(who + "the package holds " + std::to_string(n)
            + " components; this slice is a BINARY.  Three or more components"
              " on the rate-based segments are slice B4a (the effective-"
              "diffusivity film, DEV.md 4c C329 decision (2) amended); for a"
              " multicomponent column today select `model fullMESH;`.");
    if (thermo.hasReactiveEquilibrium())
        throw std::runtime_error(who + "the package resolves reactive"
            " equilibrium; a reacting film is not in this slice.");
    if (thermo.hasEos() && !thermo.eos().isIdeal())
        throw std::runtime_error(who + "the vapour is not an ideal gas (the"
            " package declares a non-ideal equation of state).  The interface energy"
            " balance prices each flux at its partial molar enthalpy, and this"
            " slice takes it as the pure component's, which is exact for an"
            " ideal-gas vapour only.  Declare `fugacityModel idealGas;`, or use"
            " `model totalReflux;`.");
    if (!thermo.hasActivity())
        throw std::runtime_error(who + "the package prices the liquid without an"
            " activity model (an equation-of-state liquid); the liquid film here"
            " is written on an activity-model liquid (gamma-phi).");
    //  A NON-IDEAL LIQUID RUNS, with the thermodynamic factor taken as 1 and
    //  the risk said (DEV.md 4c C329, decision (2) amended and B4b narrowed:
    //  the liquid Maxwell-Stefan film is not planned).
    //  C729 S2: the section's Henry handling is single-solvent.
    thermo.refuseMixedHenryGroup("rate-based packed section",
        "its interface and film equations are written for one Henry solvent"
        " (`formulation diluteSolution`) and do not read a mixed-solvent group.");
    const bool idealLiquid = (thermo.activity().modelName() == "ideal");
    {
        const std::string ctype = operDict->found("condenser")
            ? operDict->subDict("condenser")->lookupWordOrDefault("type", "total") : "total";
        if (ctype != "total")
            throw std::runtime_error(who + "the bed's top is modelled with a TOTAL"
                " condenser (`condenser { type total; }`).");
    }

    //  ---- The limit, a declared check mode ---------------------------------
    const std::string limitWord = operDict->lookupWordOrDefault("limit", "none");
    if (limitWord != "none" && limitWord != "transferUnits")
        throw std::runtime_error(who + registryRefusal::message("rate-based limit",
            limitWord, {"transferUnits"}, "Accepted")
            + "  (Omit the key for the rate-based model itself.)");
    const bool limitMode = (limitWord == "transferUnits");

    //  ---- Specification: identical to the transfer-unit bed's ------------
    const scalar Ptop = operDict->lookupScalar("P", Dims::pressure);
    if (!(Ptop > 0.0) || !std::isfinite(Ptop))
        throw std::runtime_error(who + "the top pressure `P` must be positive; read "
            + std::to_string(Ptop) + " Pa.");
    //  With a feed the reboiler's liquid and the boil-up are RESULTS; xN and
    //  Fspec then only start the solve (below, once the bed's height is read).
    sVector xN(n, 0.0);
    scalar  Fspec = 1.0;
    if (atTotalReflux)
    {
        auto tr = operDict->subDict("totalReflux");
        if (tr->lookupWordOrDefault("specifiedAt", "reboiler") != "reboiler")
            throw std::runtime_error(who + registryRefusal::message(
                "total-reflux composition location",
                tr->lookupWordOrDefault("specifiedAt", "reboiler"), {"reboiler"}, "Accepted"));
        {
            auto comp = tr->subDict("composition");
            scalar s = 0.0;
            for (const auto& key : comp->keys())
            { const std::size_t i = thermo.indexOf(key); xN[i] = comp->lookupScalar(key); s += xN[i]; }
            if (!(s > 0.0))
                throw std::runtime_error(who + "totalReflux.composition is empty");
            for (auto& v : xN) v /= s;
            //  RB-01: a binary bed needs BOTH components at the reboiler.  With one
            //  at zero the bed is a pure fluid: its relative volatility, its
            //  reflux composition (1e-27) and its HETP mean nothing, and the HETP
            //  is NaN when the heavy key is the absent one.
            for (std::size_t i = 0; i < n; ++i)
                if (!(xN[i] > 0.0))
                    throw std::runtime_error(who + "totalReflux.composition has "
                        + thermo.comp(i).name() + " at " + std::to_string(xN[i]) + ": a binary packed bed"
                        " needs BOTH components present at the reboiler (a pure"
                        " fluid has no relative volatility and no HETP).  Give each a"
                        " positive mole fraction.");
        }
        if (!tr->found("fFactor") || tr->found("boilupRate"))
            throw std::runtime_error(who + "the boil-up is declared as `fFactor` (the"
                " reboiler vapour on the tower area), and only that.");
        Fspec = tr->lookupScalar("fFactor");
        if (!(Fspec > 0.0) || !std::isfinite(Fspec))
            throw std::runtime_error(who + "`totalReflux { fFactor }` must be positive; read "
                + std::to_string(Fspec) + " (m/s)(kg/m3)^0.5.");
    }

    auto pk = operDict->subDict("packing");
    const packingRecord::PackingBlock pb = packingRecord::readBlock(*pk, who, true);
    const bool modelDeclared = pb.modelDeclared;
    const bool delft = pb.delft;
    const bool bs = pb.bs;
    const scalar Dcol = pb.Dcol;
    const scalar Hbed = pb.Hbed;
    PackingRBF::Geometry pg = pb.pg;
    PackingDelft::Geometry dg = pb.dg;
    PackingBS::Geometry bg = pb.bg;
    const bool onda = pb.onda;
    const PackingOnda::Geometry og = pb.og;
    const std::size_t lk = pk->found("lightKey") ? thermo.indexOf(pk->lookupWord("lightKey")) : 0;
    const std::size_t hk = 1 - lk;
    //  EVERY LIQUID PROPERTY FROM THE PACKAGE (C398, A4): a value typed in a
    //  column block is refused before this (ColumnTypedProperties.H).
    if (!thermo.hasLiquidViscosity())
        throw std::runtime_error(who + "the packing model needs a liquid viscosity --"
            " `transport { liquid { viscosity { } } }` in the package, or a measured"
            " mixture value (`viscosity { measured { <name> { use method; reason"
            " \"...\"; } } }`).");
    columnTypedProperties::requireEffectiveLiquidDiffusivity(thermo, who);
    if (!thermo.hasTransport() || !thermo.hasDiffusivity() || !thermo.hasSurfaceTension())
        throw std::runtime_error(who + "the packing model needs the vapour"
            " viscosity and diffusivity and the surface tension from the package"
            " (`transport {}`).");
    if (!limitMode && (!thermo.hasThermalConductivity() || !thermo.hasLiquidConductivity()))
        throw std::runtime_error(who + "the film heat-transfer coefficients need"
            " the thermal conductivity of BOTH phases: add `transport { vapour {"
            " thermalConductivity { model Eucken; } } liquid { thermalConductivity"
            " { model SatoRiedel; } } }` (or the models the components support).");
    const scalar segmentsRead = pk->lookupScalarOrDefault("segments", 100.0);
    if (!std::isfinite(segmentsRead) || segmentsRead != std::floor(segmentsRead))
        throw std::runtime_error(who + "`segments` must be a whole number; read "
            + std::to_string(segmentsRead) + " (a bed is cut into a whole number of segments).");
    const int Mdecl = static_cast<int>(segmentsRead);
    if (Mdecl < rateBased::minSegments)
        throw std::runtime_error(who + "`segments " + std::to_string(Mdecl) + "` is below"
            " the minimum of " + std::to_string(rateBased::minSegments)
            + " segments this model accepts; declare at least that many (the run"
              " also solves the bed on half the segments, prints both answers,"
              " and refuses a count whose measured error estimate exceeds 1 %).");

    ProductSpec ps;
    if (!atTotalReflux)
    {
        ps = readProducts(dict, operDict, thermo, who, Hbed, limitMode);
        xN = ps.z;
        if (ps.bottom == ProductSpec::Bottom::fFactor) Fspec = ps.bottomValue;
    }

    const scalar A_T = 0.25 * constant::pi * Dcol * Dcol;
    //  M and dz change once: the bed is solved on Mdecl/2 segments first (the
    //  companion solve that MEASURES the discretisation error), then on Mdecl.
    const rateBased::SegmentLayout lay{n};
    const std::size_t B = lay.block();

    //  ---- Thermodynamic helpers (one package, one surface) ----------------
    auto normalised = [&](const sVector& z)
    {
        sVector o(z); scalar s = 0.0;
        for (auto v : o) s += v;
        if (s > 0.0) for (auto& v : o) v /= s;
        return o;
    };
    auto composition = [&](scalar zlk)
    { sVector v(n, 0.0); v[lk] = zlk; v[hk] = 1.0 - zlk; return v; };
    auto MWof = [&](const sVector& z)
    { scalar m = 0.0; for (std::size_t i = 0; i < n; ++i) m += z[i] * thermo.comp(i).MW(); return m; };
    bool bubbleFailed = false;
    auto bubble = [&](const sVector& xl, scalar P, scalar Tg)
    {
        bool ok = true;
        const scalar T = bubbleT(thermo, normalised(xl), P, Tg, 1.0e-12, nullptr, &ok);
        if (!ok) bubbleFailed = true;
        return T;
    };
    auto Kat = [&](scalar T, scalar P, const sVector& xl, const sVector& yv)
    { return thermo.Kvec(T, P, normalised(xl), normalised(yv)); };
    auto eqVap = [&](const sVector& xl, scalar T, scalar P)
    {
        const sVector K = Kat(T, P, xl, xl);
        sVector y(n, 0.0); scalar s = 0.0;
        for (std::size_t i = 0; i < n; ++i) { y[i] = K[i] * xl[i]; s += y[i]; }
        for (auto& v : y) v /= s;
        return y;
    };
    //  [J/mol of the amounts in z], a vapour or a liquid priced on the
    //  formation datum the streams use, at its own composition.
    auto hV = [&](const sVector& z, scalar T, scalar P)
    {
        scalar s = 0.0; for (auto v : z) s += v;
        return s * thermo.H_stream_formation(T, P, 1.0, normalised(z));
    };
    auto hL = [&](const sVector& z, scalar T, scalar P)
    {
        scalar s = 0.0; for (auto v : z) s += v;
        return s * thermo.H_stream_formation(T, P, 0.0, normalised(z));
    };
    //  The partial molar enthalpies at the interface: the pure components'
    //  (exact for an ideal-gas vapour, the only vapour this slice accepts, and
    //  for an ideal-solution liquid; a NON-ideal liquid is accepted too, and
    //  its partial molar enthalpies are read off the mixture below).
    std::vector<sVector> unitVec(n, sVector(n, 0.0));
    for (std::size_t i = 0; i < n; ++i) unitVec[i][i] = 1.0;
    //  The liquid's partial molar enthalpies at the interface.  For an ideal
    //  solution they ARE the pure liquids' (exact).  Otherwise they are read
    //  off the mixture's own enthalpy, which carries the activity model's
    //  excess enthalpy: for a binary H_1 = h + x_2 dh/dx_1, H_2 = h - x_1
    //  dh/dx_1, the slope a central difference of step 1e-5.
    auto liquidPartialMolar = [&](scalar T, scalar P, const sVector& xI)
    {
        sVector Hb(n, 0.0);
        if (idealLiquid)
        {
            for (std::size_t i = 0; i < n; ++i)
                Hb[i] = thermo.H_stream_formation(T, P, 0.0, unitVec[i]);
            return Hb;
        }
        const sVector xn = normalised(xI);
        const scalar h = 1.0e-5;
        const scalar x1 = std::min(std::max(xn[0], h), 1.0 - h);
        sVector xp(n), xmn(n);
        xp[0] = x1 + h; xp[1] = 1.0 - xp[0];
        xmn[0] = x1 - h; xmn[1] = 1.0 - xmn[0];
        const scalar dh = (thermo.H_stream_formation(T, P, 0.0, xp)
                         - thermo.H_stream_formation(T, P, 0.0, xmn)) / (2.0 * h);
        const scalar hm = thermo.H_stream_formation(T, P, 0.0, xn);
        Hb[0] = hm + xn[1] * dh;
        Hb[1] = hm - xn[0] * dh;
        return Hb;
    };
    //  The formation-enthalpy probe: asked at the REBOILER's own state (below,
    //  once its bubble point is known), not at a temperature of its own -- a
    //  probe at a fixed 350 K raised extrapolation caveats for a state the bed
    //  never visits (RB-09).  Its job is only to turn a record without
    //  `standardThermochemistry` into a refusal with a remedy.
    auto probeFormationEnthalpy = [&](scalar T, scalar P)
    {
        try
        {
            (void)hV(xN, T, P);
            (void)hL(xN, T, P);
        }
        catch (const std::exception& e)
        {
            rethrowHardRefusal();   // C398 TG-01: a hard refusal is never a number
            throw std::runtime_error(who + "the components carry no formation"
                " enthalpy the energy balances can be written on (" + std::string(e.what())
                + "); add the `standardThermochemistry` block to their records.");
        }
    };
    //  The slope of the equilibrium line at a liquid of light-key fraction
    //  xlk, by the central difference the transfer-unit bed uses.
    auto ystarAndSlope = [&](scalar xlk, scalar P, scalar Tg, scalar& ys, scalar& m)
    {
        const sVector xx = composition(xlk);
        const scalar Tb = bubble(xx, P, Tg);
        ys = eqVap(xx, Tb, P)[lk];
        const scalar h = std::min({1.0e-4, 0.5 * xlk, 0.5 * (1.0 - xlk)});
        auto ysOf = [&](scalar xv) { const sVector q = composition(xv);
            return eqVap(q, bubble(q, P, Tb), P)[lk]; };
        m = (h > 0.0) ? (ysOf(xlk + h) - ysOf(xlk - h)) / (2.0 * h) : 1.0;
        return Tb;
    };

    //  ---- The reboiler: an equilibrium stage at the bed's bottom pressure --
    struct Reboiler { scalar P = 0.0, T = 0.0, V = 0.0; sVector y; };
    auto reboilerAt = [&](scalar Pb, scalar Tg)
    {
        Reboiler r;
        r.P = Pb;
        r.T = bubble(xN, Pb, Tg);
        r.y = eqVap(xN, r.T, Pb);
        const scalar rhoV = thermo.density(r.T, Pb, r.y, DensityPhase::Vapour);
        r.V = Fspec * A_T * std::sqrt(rhoV) / MWof(r.y);       // kmol/s
        return r;
    };

    Reboiler reb = reboilerAt(Ptop, 350.0);
    //  THE REFERENCE BOIL-UP every rate is divided by: the declared one at total
    //  reflux; with a feed, the boil-up of constant molar overflow (a scale: the
    //  solved boil-up is another number, and is the one reported).
    const Traffic traffic = atTotalReflux ? Traffic{} : constantOverflow(ps, reb.V, who);
    const scalar Vref = atTotalReflux ? reb.V : traffic.vBottom;
    probeFormationEnthalpy(reb.T, Ptop);
    const scalar lamRef = hV(reb.y, reb.T, Ptop) - hL(reb.y, reb.T, Ptop);

    //  Billet-Schultes: what left the paper's window, and where the bed sits.
    struct BsRange { std::string unit; scalar lo = 0, hi = 0, vmin = 0, vmax = 0; };
    std::map<std::string, BsRange> bsOutside;
    int bsAbove = 0, bsFloored = 0, bsSegmentsSeen = 0;
    scalar bsUVSmin = 1.0e300, bsUVFlmin = 1.0e300;

    //  ---- The coefficients of one segment at its mid-state ----------------
    auto coefficientsAt = [&](const sVector& ym, const sVector& xm, scalar TVm,
                              scalar TLm, scalar vm, scalar lm, scalar Pm, scalar dz)
    {
        SegmentCoefficients c;
        const sVector yv = normalised(ym), xl = normalised(xm);
        const scalar rhoG = thermo.density(TVm, Pm, yv, DensityPhase::Vapour);
        const scalar rhoL = TrayHydraulics::liquidDensity(thermo, TLm, Pm, xl).rho;
        const scalar MV = MWof(yv), ML = MWof(xl);
        PackingRBF::State st;
        st.UGs = vm * Vref * MV / (rhoG * A_T);
        st.ULs = lm * Vref * ML / (rhoL * A_T);
        st.rhoG = rhoG; st.rhoL = rhoL;
        st.muG = thermo.viscosityGas(TVm, yv);
        st.muL = liquidProperty::evaluate(thermo, liquidProperty::Property::viscosity, TLm, Pm, xl).value;
        st.sigma = liquidProperty::evaluate(thermo, liquidProperty::Property::surfaceTension, TLm, Pm, xl).value;
        st.DG = thermo.diffusivityGas(TVm, Pm, 0, 1);
        //  THE DECLARED QUANTITY (C398 slice (d)): the effective liquid
        //  diffusivity of the binary by the property dictionary's composition
        //  rule, the thermodynamic factor taken as 1 -- the same value the
        //  transfer-unit bed takes, so the limit compares like with like.
        st.DL = liquidProperty::evaluate(thermo, liquidProperty::Property::diffusivity, TLm, Pm, xl).value;
        c.DL = st.DL; c.muL = st.muL; c.TL = TLm; c.P = Pm; c.xlk = xl[lk];
        scalar ys = 0.0;
        (void)ystarAndSlope(xl[lk], Pm, TLm, ys, c.m);
        st.lambda = c.m * vm / lm;
        PackingBS::Result rb;
        PackingRBF::Result r;
        if (bs) { rb = PackingBS::evaluate(bg, st); r = rb; }
        else r = delft ? PackingDelft::evaluate(dg, st) : PackingRBF::evaluate(pg, st);
        if (onda)
        {
            //  Onda 1968: a_w, k_L, k_G; the hydraulics (holdup, dP, flooding) stay
            //  Billet-Schultes'.  The transfer units are rebuilt on Onda's films.
            const PackingOnda::Result ro = PackingOnda::evaluate(og, st);
            r.ae = ro.aw; r.kL = ro.kL; r.kG = ro.kG;
            r.HG = st.UGs / (r.kG * r.ae);
            r.HL = st.ULs / (r.kL * r.ae);
            r.HOG = transferUnits::heights(r.HG, r.HL, st.lambda).HOG;
        }
        if (r.flooded)
        {
            std::ostringstream o;
            if (bs)
                o << who << "the packed bed FLOODS (Billet-Schultes: u_V = " << st.UGs
                  << " m/s >= the flooding point u_V,Fl = " << rb.uVFl << " m/s; loading point "
                  << rb.uVS << " m/s) at F = " << st.UGs * std::sqrt(rhoG)
                  << " (m/s)(kg/m3)^0.5, P = " << Pm * 1.0e-5 << " bar.";
            else
                o << who << "the packed bed FLOODS (no Rocha-Bravo-Fair holdup below "
                  << pg.dPflood << " Pa/m) at F = " << st.UGs * std::sqrt(rhoG)
                  << " (m/s)(kg/m3)^0.5, P = " << Pm * 1.0e-5 << " bar.";
            throw std::runtime_error(o.str());
        }
        if (bs)
        {
            ++bsSegmentsSeen;
            if (rb.aboveLoading) ++bsAbove;
            if (rb.sigmaFloored) ++bsFloored;
            bsUVSmin = std::min(bsUVSmin, rb.uVS); bsUVFlmin = std::min(bsUVFlmin, rb.uVFl);
            for (const auto& o : rb.outside)
            {
                auto it = bsOutside.find(o.name);
                if (it == bsOutside.end())
                    bsOutside[o.name] = {o.unit, o.lo, o.hi, o.value, o.value};
                else
                { it->second.vmin = std::min(it->second.vmin, o.value);
                  it->second.vmax = std::max(it->second.vmax, o.value); }
            }
        }
        const scalar cG = rhoG / MV, cL = rhoL / ML;           // kmol/m3
        c.betaV = cG * r.kG * r.ae * A_T * dz / Vref;
        c.betaL = cL * r.kL * r.ae * A_T * dz / Vref;
        c.dP = r.dP;
        c.HG = r.HG; c.HL = r.HL; c.HOG = transferUnits::heights(r.HG, r.HL, st.lambda).HOG;
        c.F = st.UGs * std::sqrt(rhoG);
        c.uL = st.ULs * 3600.0;
        c.aeOverAp = r.ae / pg.ap;
        c.holdup = r.hL;
        c.flood = bs ? rb.floodFraction : r.dP / pg.dPflood;
        if (!limitMode)
        {
            //  THE HEAT/MASS-TRANSFER ANALOGY on the same films.  Vapour: the
            //  coefficient is a Sherwood correlation Sh ~ Re^a Sc^(1/3), so
            //  the same correlation for heat (Nu ~ Re^a Pr^(1/3)) gives
            //  h_G = k_G (rho c_p)_G (alpha_G / D_G)^(2/3).  Liquid: the
            //  coefficient is penetration theory, k_L = 2 (D_L/(pi t))^0.5, so
            //  the same contact time gives h_L = k_L (rho c_p)_L (alpha_L/D_L)^(1/2).
            const scalar dT = 0.05;
            const scalar cpV = (thermo.H_stream_formation(TVm + dT, Pm, 1.0, yv)
                              - thermo.H_stream_formation(TVm - dT, Pm, 1.0, yv)) / (2.0 * dT);
            const scalar cpL = (thermo.H_stream_formation(TLm + dT, Pm, 0.0, xl)
                              - thermo.H_stream_formation(TLm - dT, Pm, 0.0, xl)) / (2.0 * dT);
            const scalar lamG = thermo.thermalConductivityGas(TVm, yv);
            const scalar lamL = liquidProperty::evaluate(thermo,
                liquidProperty::Property::thermalConductivity, TLm, Pm, xl).value;
            const packingRecord::FilmHeat fh = packingRecord::filmHeatCoefficients(
                r.kG, r.kL, cG, cL, cpV, cpL, lamG, lamL, st.DG, st.DL);
            const scalar hGc = fh.hG, hLc = fh.hL;
            //  W/K per (kmol/s) of V_ref = J/(kmol K); /1000 -> J/(mol K).
            c.gamV = hGc * r.ae * A_T * dz / (Vref * 1000.0);
            c.gamL = hLc * r.ae * A_T * dz / (Vref * 1000.0);
        }
        return c;
    };

    //  ---- THE KERNEL, given this package and this packing ----------------
    rateBased::Physics physics;
    physics.n = n;
    physics.lk = lk;
    physics.limitMode = limitMode;
    physics.lamRef = lamRef;
    physics.K = Kat;
    physics.equilibrium = ystarAndSlope;
    physics.bubble = bubble;
    physics.hV = hV;
    physics.hL = hL;
    physics.partialL = liquidPartialMolar;
    physics.partialV = [&](scalar T, scalar P)
    {
        sVector h(n, 0.0);
        for (std::size_t i = 0; i < n; ++i) h[i] = thermo.H_stream_formation(T, P, 1.0, unitVec[i]);
        return h;
    };
    physics.coefficients = coefficientsAt;
    rateBased::SegmentedBed bed(physics, who);
    //  THE TOTAL CONDENSER: the reflux is the top vapour, returned at its
    //  bubble point at the declared top pressure, L_0 = V_0.
    bed.top = [&](const sVector& yTop, scalar vTop, scalar TVtop)
    { return rateBased::LiquidIn{yTop, vTop, bubble(yTop, Ptop, TVtop), Ptop}; };
    bed.bottomAt = [&](scalar Pb)
    {
        reb = reboilerAt(Pb, reb.T);
        return rateBased::VapourIn{reb.y, reb.V / Vref, reb.T, Pb};
    };
    if (!atTotalReflux)
    {
        //  THE TOTAL CONDENSER WITH A PRODUCT: the liquid returned is the top
        //  vapour's composition at its bubble point (or at the declared
        //  `refluxTemperature`), its rate R/(R + 1) of the top vapour or what a
        //  declared distillate leaves of it.  No unknown: it stays in block 0.
        bed.top = [&](const sVector& yTop, scalar vTop, scalar TVtop)
        {
            return rateBased::LiquidIn{yTop, ps.byReflux ? ps.R / (ps.R + 1.0) * vTop : vTop - ps.D / Vref,
                                       ps.Treflux > 0.0 ? ps.Treflux : bubble(yTop, Ptop, TVtop), Ptop};
        };
        bed.reboiler.active = true;
        bed.reboiler.specification = [&](const sVector& yR, scalar TR, scalar v, scalar b, scalar P)
        {
            switch (ps.bottom)
            {
                case ProductSpec::Bottom::bottomsRate: return b - ps.bottomValue / Vref;
                case ProductSpec::Bottom::boilupRatio: return v - ps.bottomValue * b;
                case ProductSpec::Bottom::fFactor:
                {
                    const scalar rhoV = thermo.density(TR, P, normalised(yR), DensityPhase::Vapour);
                    return v - ps.bottomValue * A_T * std::sqrt(rhoV) / (MWof(normalised(yR)) * Vref);
                }
                //  (refluxRatio, distillateRate): both name the top, so the
                //  bottom's row is the column's overall balance, B = F - D.
                default: return b - (ps.F - ps.D) / Vref;
            }
        };
        bed.traffic.v = {traffic.vTop / Vref, traffic.vBottom / Vref};
        bed.traffic.l = {traffic.lTop / Vref, traffic.lBottom / Vref};
        bed.traffic.d = traffic.d / Vref;
        bed.traffic.b = traffic.b / Vref;
    }
    //  THE FEED AT ITS FACE, each part at the feed's own temperature, pressure
    //  and enthalpy (never the bed's).
    rateBased::FaceFeed faceFeed;
    //  THE SECTIONS: the declared segments shared in proportion to height, an
    //  even number and at least minSegments in each (each is halved for the
    //  companion solve).
    std::vector<rateBased::Section> sections;
    if (!atTotalReflux)
    {
        faceFeed.l = ps.FL / Vref; faceFeed.v = ps.FV / Vref;
        faceFeed.x = ps.x; faceFeed.y = ps.y; faceFeed.T = ps.T;
        if (!limitMode)
        {
            if (ps.FL > 0.0) faceFeed.hl = hL(ps.x, ps.T, ps.P);
            if (ps.FV > 0.0) faceFeed.hv = hV(ps.y, ps.T, ps.P);
        }
        for (const scalar h : {ps.height, Hbed - ps.height})
            sections.push_back({2 * std::max(rateBased::minSegments / 2,
                static_cast<int>(std::lround(0.5 * Mdecl * h / Hbed))), h});
    }
    const sVector& X = bed.X();
    const std::vector<scalar>& Pface = bed.faceP();
    const std::vector<SegmentCoefficients>& coef = bed.coefficients();

    int passes = 0, newtonIts = 0;
    scalar offBand = std::numeric_limits<scalar>::quiet_NaN();
    int auditedAt = 0;
    int verifiedEarlierAt = 0;    // shape audited by an earlier solve of this run

    //  ---- ONE SOLVE OF THE BED on a given number of segments ---------------
    auto solveBed = [&](int segments, bool halved)
    {
        if (atTotalReflux) bed.grid(segments, Hbed, Ptop);
        else
        {
            std::vector<rateBased::Section> g = sections;
            if (halved) for (auto& s : g) s.segments /= 2;
            bed.grid(g, Ptop, {faceFeed});
        }
        const rateBased::SolveReport r = bed.solve();
        passes = r.passes;
        newtonIts += r.newtonIts;
        if (r.auditedAt) auditedAt = r.auditedAt;
        if (r.verifiedEarlierAt) verifiedEarlierAt = r.verifiedEarlierAt;
        if (r.auditedAt || r.verifiedEarlierAt) offBand = r.offBand;
        //  THE HYDRAULIC LIMIT the transfer-unit bed applies: no steady bed
        //  whose mean pressure drop exceeds the flooding drop (1025 Pa/m).
        //  Rocha-Bravo-Fair floods inside its own holdup solve before this;
        //  the Delft model has no flooding criterion of its own and would
        //  otherwise run on to any load.
        const scalar meanDrop = (Pface.back() - Ptop) / Hbed;
        if (!bs && meanDrop > pg.dPflood)
        {
            std::ostringstream o;
            o << who << "the bed's mean pressure drop " << meanDrop << " Pa/m exceeds the"
                 " flooding drop " << pg.dPflood << " Pa/m at F = " << coef.back().F
              << " (m/s)(kg/m3)^0.5 -- beyond the hydraulic limit the transfer-unit bed"
                 " applies, no steady bed is reported.";
            throw std::runtime_error(o.str());
        }
    };

    //  ---- The bed's HETP and end compositions on the current solve --------
    struct Ends { scalar HETP = 0.0, Nt = 0.0, alpha = 0.0, xT = 0.0, xB = 0.0, Ttop = 0.0; };
    auto endsOf = [&]()
    {
        Ends e;
        const sVector y0(X.begin() + lay.y(), X.begin() + lay.y() + n);
        const std::size_t bl = X.size() - B + lay.x();
        const sVector xb(X.begin() + bl, X.begin() + bl + n);
        e.Ttop = bubble(y0, Ptop, X[lay.TV()]);
        const scalar Tbelow = bubble(xb, Pface.back(), reb.T);
        auto alphaAt = [&](const sVector& z, scalar T, scalar P)
        { const sVector K = Kat(T, P, z, z); return K[lk] / K[hk]; };
        e.alpha = std::sqrt(alphaAt(y0, e.Ttop, Ptop) * alphaAt(xb, Tbelow, Pface.back()));
        e.xT = normalised(y0)[lk];
        e.xB = normalised(xb)[lk];
        e.Nt = std::log((e.xT / (1.0 - e.xT)) / (e.xB / (1.0 - e.xB))) / std::log(e.alpha);
        e.HETP = Hbed / e.Nt;
        return e;
    };

    //  ---- The two products on the current solve (a bed with a feed) --------
    struct Products { scalar D = 0.0, B = 0.0, V = 0.0, TR = 0.0, Tdrum = 0.0; sVector xD, xR, yR; };
    auto productsOf = [&]()
    {
        Products q;
        const auto rb = bed.reboilerState(X);
        const sVector y0(X.begin() + lay.y(), X.begin() + lay.y() + n);
        const rateBased::LiquidIn reflux = bed.top(y0, X[lay.v()], X[lay.TV()]);
        q.D = Vref * (X[lay.v()] - reflux.l);
        q.B = Vref * rb.b; q.V = Vref * rb.v; q.TR = rb.T; q.Tdrum = reflux.T;
        q.xD = normalised(y0); q.xR = normalised(rb.x); q.yR = normalised(rb.y);
        return q;
    };

    //  THE COMPANION SOLVE ON HALF THE SEGMENTS, then the declared count.
    //  The box scheme is second order, so the error of the fine answer is
    //  estimated as |HETP_M - HETP_M/2| / 3 (Richardson): a MEASUREMENT on
    //  this bed, printed, and refused above 1 %.
    //  With a feed the measured quantities are the two products (below).
    const int M = atTotalReflux ? Mdecl : sections[0].segments + sections[1].segments;
    const int Mhalf = M / 2;
    solveBed(Mhalf, true);
    const Ends     half         = atTotalReflux ? endsOf() : Ends{};
    const Products halfProducts = atTotalReflux ? Products{} : productsOf();
    solveBed(M, false);
    if (bubbleFailed)
        std::cout << "  [rateBased] " << unit << ": WARNING -- a bubble point did"
                     " not meet its tolerance during the solve.\n";
    const std::size_t nUnknowns = bed.nUnknowns();

    //  ---- What the converged segments say --------------------------------
    auto at = [&](int k, std::size_t off) { return X[static_cast<std::size_t>(k) * B + off]; };
    auto vecAt = [&](int k, std::size_t off)
    { const std::size_t b = static_cast<std::size_t>(k) * B + off; return sVector(X.begin() + b, X.begin() + b + n); };
    //  Discretisation estimate and per-segment quantities.
    scalar rMax = 0.0, ratioMin = 1e300, ratioMax = -1e300, ratioSum = 0.0;
    scalar dTvMax = 0.0, dTlMax = 0.0, phiMax = 0.0, sumDP = 0.0, sumAe = 0.0, sumHold = 0.0, sumUL = 0.0, maxFlood = 0.0;
    int ratioCount = 0;
    scalar shareMin = 1.0e300, shareMax = -1.0e300, shareSum = 0.0;
    profile_ = UnitProfile{};
    profile_.xAxis = "z";
    for (int k = 0; k < M; ++k)
    {
        const Mid s = bed.mid(X, k);
        const SegmentCoefficients& c = coef[k];
        //  H_G = dz v/beta_V, H_L = dz l/beta_L, H_OG = H_G + (m v/l) H_L: the
        //  liquid film's share of the overall resistance is (m v/l) H_L / H_OG.
        const scalar dz = bed.dz(k);
        const scalar HGk = dz * s.vm / c.betaV, HLk = dz * s.lm / c.betaL;
        const transferUnits::Heights tu = transferUnits::heights(HGk, HLk, c.m * s.vm / s.lm);
        const scalar HOGk = tu.HOG, share = tu.liquidShare;
        shareMin = std::min(shareMin, share); shareMax = std::max(shareMax, share); shareSum += share;
        rMax = std::max(rMax, dz / HOGk);
        const scalar wl = at(k, lay.w() + lk), wh = at(k, lay.w() + hk);
        const scalar wt = wl + wh;
        if (std::abs(wl) > 1.0e-14)
        {
            const scalar ratio = -wh / wl;
            ratioMin = std::min(ratioMin, ratio); ratioMax = std::max(ratioMax, ratio);
            ratioSum += ratio; ++ratioCount;
        }
        const scalar TI = at(k, lay.TI());
        dTvMax = std::max(dTvMax, std::abs(TI - s.TVm));
        dTlMax = std::max(dTlMax, std::abs(s.TLm - TI));
        phiMax = std::max(phiMax, std::abs(wt) / c.betaV);
        sumDP += c.dP; sumAe += c.aeOverAp; sumHold += c.holdup; sumUL += c.uL;
        maxFlood = std::max(maxFlood, c.flood);
        const scalar toFlux = Vref / (A_T * dz);    // kmol/(m3 s) of bed
        const int sec = bed.sectionOf(k);
        const scalar zSection = (sec == 0) ? 0.0 : ps.height;      // the feed's face
        profile_.columns["z"].push_back(zSection + (k - bed.firstOf(sec) + 0.5) * dz);
        profile_.columns["P"].push_back(0.5 * (Pface[k] + Pface[k + 1]));
        profile_.columns["T_V"].push_back(s.TVm);
        profile_.columns["T_I"].push_back(TI);
        profile_.columns["T_L"].push_back(s.TLm);
        profile_.columns["y_" + thermo.comp(lk).name()].push_back(s.ym[lk]);
        profile_.columns["x_" + thermo.comp(lk).name()].push_back(s.xm[lk]);
        profile_.columns["yI_" + thermo.comp(lk).name()].push_back(at(k, lay.yI() + lk));
        profile_.columns["xI_" + thermo.comp(lk).name()].push_back(at(k, lay.xI() + lk));
        profile_.columns["Na_" + thermo.comp(lk).name()].push_back(wl * toFlux);
        profile_.columns["Na_" + thermo.comp(hk).name()].push_back(wh * toFlux);
        profile_.columns["V"].push_back(s.vm * Vref);
        profile_.columns["L"].push_back(s.lm * Vref);
        profile_.columns["HOG"].push_back(HOGk);
        profile_.columns["HG"].push_back(HGk);
        profile_.columns["HL"].push_back(HLk);
        profile_.columns["m"].push_back(c.m);
        profile_.columns["liquidFilmShare"].push_back(share);
        //  C398 ruling 7: what the liquid film took from the package, and where.
        profile_.columns["D_L"].push_back(c.DL);
        profile_.columns["mu_L"].push_back(c.muL);
        profile_.columns["liquidFilm_T"].push_back(c.TL);
        profile_.columns["liquidFilm_P"].push_back(c.P);
        profile_.columns["liquidFilm_x_" + thermo.comp(lk).name()].push_back(c.xlk);
    }

    //  ---- What the two reports share: the model and its risks, the structure
    //  the Newton solved, the profile, the KPIs of the packing ----------------
    auto describeModel = [&](std::ostringstream& rep, const std::string& title, const std::string& ends)
    {
        rep << "\n=============  DistillationColumn (rate-based packed bed, " << title << ")  =============\n"
            << "  " << (limitMode ? "LIMIT `transferUnits`: linear equilibrium over each segment,"
                                    " equimolar counter-diffusion, each bulk at its bubble point --"
                                    " the transfer-unit bed, solved as segments (a check mode)"
                                  : "two films, interface equilibrium, interface energy balance:"
                                    " the fluxes are NOT assumed equimolar") << "\n"
            << "  correlation: " << (onda ? "Onda, Takeuchi & Okumoto (J. Chem. Eng. Japan 1 (1968) 56: a_w, k_L, k_G); hydraulics: Billet-Schultes (Trans IChemE 77A (1999) 498, Table 2 constants of the packing)"
                                       : bs ? "Billet-Schultes (Trans IChemE 77A (1999) 498, Table 2 constants of the packing)"
                                       : delft ? "Delft (Olujic et al. 1999; Fair et al. 2000 Tables 2, 4)"
                                           : "Rocha-Bravo-Fair (IECR 32 (1993) 641; 35 (1996) 1660)")
            << (modelDeclared ? " (declared)" : " (the default for a structured packing; `packing { model ...; }` selects)") << "\n"
            << "  flow: PLUG flow in both phases (box scheme: each film driven by the mean of the"
               " segment's inlet and outlet); the films are algebraic (no discretisation inside a film).\n"
               "    RISK: axial mixing and liquid maldistribution are not modelled; where a real bed has"
               " them its HETP is larger than this one, and nothing here measures by how much\n"
            << "  ends: " << ends << "\n"
            << "  liquid Fick diffusivity: the effective value the property dictionary declares -- rule "
            << liquidTransport::ruleName(thermo.liquidDiffusivityDeclaration().rule) << " ("
            << liquidTransport::ruleEquation(thermo.liquidDiffusivityDeclaration().rule)
            << ") on infinite-dilution values from "
            << (thermo.liquidDiffusivityDeclaration().defaultModel.empty() ? std::string("the case's entries")
                : thermo.liquidDiffusivityDeclaration().defaultModel
                  + (thermo.liquidDiffusivityDeclaration().entries.empty() ? "" : " and the case's entries"))
            << ", with the thermodynamic factor Gamma taken as 1"
            << (idealLiquid ? " -- exact here: the liquid is an ideal solution.\n"
                            : (" -- NOT exact here: the activity model is `" + thermo.activity().modelName()
                               + "`.\n    RISK: the liquid film's flux is off by the factor Gamma (which can be far"
                                 " from 1 near a liquid-liquid split); the result leans on that only as far as"
                                 " the liquid film carries the resistance (its share below)\n"))
            << "  liquid film's share of the overall resistance, (lambda H_L)/H_OG along the bed: min "
            << std::setprecision(3) << shareMin << ", mean " << shareSum / M << ", max " << shareMax
            << ".\n    k_L goes as D_L^(1/2) in both packing models, so a liquid diffusivity wrong by a factor"
               " Gamma moves H_OG by share x (Gamma^(-1/2) - 1): Gamma = 0.5 would move it by up to "
            << std::setprecision(3) << 100.0 * shareMax * (std::sqrt(2.0) - 1.0) << " % on this bed\n";
        if (!limitMode)
            rep << "  enthalpies across the interface: each flux carries the pure vapour's enthalpy (exact for the"
                   " ideal-gas vapour this slice accepts) and the liquid's partial molar enthalpy ("
                << (idealLiquid ? "the pure liquid's: exact for an ideal solution" : "from the mixture's enthalpy, its excess enthalpy included")
                << ").\n    RISK: the vapour is priced as an ideal gas; at higher pressure its own departure"
                   " from that enters the interface energy balance and with it the split of the two fluxes\n";
        if (!limitMode)
            rep << "  film heat transfer: the same coefficients by the heat/mass analogy (vapour Chilton-Colburn,"
                   " (alpha/D)^(2/3); liquid penetration, (alpha/D)^(1/2)); low-flux coefficients, no"
                   " high-flux correction (largest rate factor |N_t|/(c k_G) = "
                << std::setprecision(3) << phiMax << ").\n    RISK: no heat-transfer measurement in a packed"
                   " bed checks the analogy; the interface temperature and the departure from equimolar"
                   " transfer below rest on it, the composition profile much less\n";
        if (!limitMode && delft)
            rep << "  NOTE (Delft): the vapour film here is not a Sc^(1/3) power law (laminar and turbulent terms"
                   " added in quadrature), so the Chilton-Colburn analogy above is an approximation for it, not"
                   " an identity; it moves the interface temperature and the flux ratio, not the balances.\n"
                   "  NOTE (Delft): the Delft correlations carry no flooding criterion of their own;"
                   " dP_over_dPflood_max is the pressure drop over the Rocha-Bravo-Fair flooding drop ("
                << pg.dPflood << " Pa/m, Rocha-Bravo-Fair 1993), a reference ratio, not Delft's own limit.\n";
        if (bs)
        {
            rep << "  NOTE (Billet-Schultes): the six constants of the packing are FITTED by the authors to their own"
                   " database (3500+ points, 70 packings), so this packing is in-sample for the law; the paper's"
                   " stated mean deviations (Table 3) are 5 % loading/flooding, 6.7 % holdup, 9.1 % pressure drop,"
                   " 14.1 % mass transfer in rectification.  Loading point "
                << std::setprecision(4) << bsUVSmin << " m/s, flooding point " << bsUVFlmin
                << " m/s (lowest over the bed); the bed is above its loading point in " << bsAbove << " of "
                << bsSegmentsSeen << " coefficient evaluations.\n"
                   "  NOTE (Billet-Schultes): the system is taken as neutral or positive in surface tension"
                   " (the Marangoni correction of Eqs 17-20 for NEGATIVE systems is not implemented); 'water' in"
                   " Eqs 15 and 44 is water at 20 C (0.0728 N/m, 1.002 mPa s, 998.2 kg/m3), which the paper does not"
                   " state.\n";
            if (bsFloored)
                rep << "  NOTE (Billet-Schultes): the surface tension was below 0.03 N/m in " << bsFloored
                    << " evaluations and is floored at 0.03 N/m in Eqs 9 and 15 (paper, p. 500).\n";
            if (bsOutside.empty())
                rep << "  Billet-Schultes window (Table 1, mass-transfer column): every state inside.\n";
            for (const auto& kv : bsOutside)
                rep << "  WARNING (Billet-Schultes window, Table 1): " << kv.first << " from "
                    << std::setprecision(4) << kv.second.vmin << " to " << kv.second.vmax << " " << kv.second.unit
                    << " is outside the paper's range " << kv.second.lo << " to " << kv.second.hi << " "
                    << kv.second.unit << "; the law is extrapolated there.\n";
        }
    };
    auto auditText = [&]()
    {
        std::ostringstream o;
        o << (auditedAt ? "VERIFIED on the first Newton of the " + std::to_string(auditedAt)
                        + "-segment solve, max off-band |J| = "
                      : verifiedEarlierAt ? "VERIFIED earlier in this run for this shape (" + std::to_string(verifiedEarlierAt)
                        + " segments, " + std::to_string(B) + " per segment; audited once per process, not again on this solve), max off-band |J| = "
                      : std::string("declared, not audited (the dense audit runs at <= 3000 unknowns)"));
        if (auditedAt || verifiedEarlierAt)
            o << std::scientific << std::setprecision(2) << offBand << std::defaultfloat;
        return o.str();
    };
    auto profileTable = [&](std::ostringstream& rep)
    {
        rep << "      z [m]   P [mbar]   T_V [K]   T_I [K]   T_L [K]   y(" << thermo.comp(lk).name()
            << ")   x       -N_" << thermo.comp(hk).name() << "/N_" << thermo.comp(lk).name()
            << "   H_OG [m]\n";
        for (int k = 0; k < M; k += std::max(1, M / 10))
        {
            const scalar wl = at(k, lay.w() + lk), wh = at(k, lay.w() + hk);
            rep << "    " << std::fixed << std::setw(7) << std::setprecision(3) << profile_.columns["z"][k] << "  "
                << std::setw(8) << std::setprecision(3) << profile_.columns["P"][k] * 1.0e-2 << "  "
                << std::setw(8) << std::setprecision(3) << profile_.columns["T_V"][k] << "  "
                << std::setw(8) << std::setprecision(3) << profile_.columns["T_I"][k] << "  "
                << std::setw(8) << std::setprecision(3) << profile_.columns["T_L"][k] << "  "
                << std::setw(8) << std::setprecision(5) << profile_.columns["y_" + thermo.comp(lk).name()][k] << "  "
                << std::setw(8) << std::setprecision(5) << profile_.columns["x_" + thermo.comp(lk).name()][k] << "  "
                << std::setw(8) << std::setprecision(5) << (std::abs(wl) > 0.0 ? -wh / wl : 0.0) << "  "
                << std::setw(7) << std::setprecision(4) << profile_.columns["HOG"][k] << "\n";
        }
    };
    auto packingKpis = [&]()
    {
        kpis_["P_bottom_bar"] = Pface[M] * 1.0e-5;
        kpis_["dP_bed_mbar_per_m"] = (Pface[M] - Ptop) * 1.0e-2 / Hbed;
        if (bs) kpis_["uV_over_uVFl_max"] = maxFlood;      // the flooding point of Billet-Schultes, Eq 36
        else    kpis_["dP_over_dPflood_max"] = maxFlood;
        kpis_["fFactor_bedTop"] = coef[0].F;
        kpis_["fFactor_bedBottom"] = coef[M - 1].F;
        kpis_["uL_mean_m3_m2h"] = sumUL / M;
        kpis_["holdup_mean"] = sumHold / M;
        kpis_["aeOverAp_mean"] = sumAe / M;
        kpis_["dzOverHOG_max"] = rMax;
        kpis_["segments"] = M;
        kpis_["liquidFilmShare_min"] = shareMin;
        kpis_["liquidFilmShare_mean"] = shareSum / M;
        kpis_["liquidFilmShare_max"] = shareMax;
        if (limitMode) return;
        kpis_["fluxRatio_min"] = ratioMin;
        kpis_["fluxRatio_max"] = ratioMax;
        kpis_["fluxRatio_mean"] = ratioCount ? ratioSum / ratioCount : 0.0;
        kpis_["TI_minus_TV_maxAbs"] = dTvMax;
        kpis_["TL_minus_TI_maxAbs"] = dTlMax;
        kpis_["rateFactor_max"] = phiMax;
    };

    //  ==== A FEED AND TWO PRODUCTS (C677 D1) ==============================
    if (!atTotalReflux)
    {
        const Products pr = productsOf();
        const scalar Pbot = Pface[M];
        const auto kmolh = [](scalar v) { return v * 3600.0; };
        const std::string lkName = thermo.comp(lk).name(), hkName = thermo.comp(hk).name();

        //  ---- what a converged profile must still satisfy ------------------
        const int kFeed = bed.firstOf(1);
        if (ps.P < Pface[kFeed] * (1.0 - 1.0e-6))
        {
            std::ostringstream o;
            o << who << "the feed '" << ps.feed << "' is at " << ps.P * 1.0e-5 << " bar and the bed at its height is at "
              << Pface[kFeed] * 1.0e-5 << " bar: it cannot flow into the bed.  Raise the stream's pressure.";
            throw std::runtime_error(o.str());
        }
        for (int k = 0; k < M; ++k)
            if (at(k, lay.v()) < 1.0e-5 || at(k, lay.l()) < 1.0e-5)
                throw std::runtime_error(who + "the bed runs DRY at " + std::to_string(profile_.columns["z"][k])
                    + " m from the top (a vapour or a liquid rate below 1e-5 of the reference boil-up); no"
                      " packed bed is reported there.  Raise the reflux or the boil-up.");
        const scalar Tbub = bubble(pr.xD, Ptop, at(0, lay.TV()));
        if (ps.Treflux > Tbub)
            throw std::runtime_error(who + "refluxTemperature " + std::to_string(ps.Treflux)
                + " K is ABOVE the distillate's bubble point " + std::to_string(Tbub)
                + " K at the top pressure; a total condenser cannot return a liquid hotter than that.");

        //  ---- the discretisation, measured on the two products -------------
        //  Each product's error relative to its IMPURITY, the number a purity
        //  is judged by.
        const scalar errD = std::abs(pr.xD[lk] - halfProducts.xD[lk]) / (3.0 * std::min(pr.xD[lk], pr.xD[hk]));
        const scalar errB = std::abs(pr.xR[lk] - halfProducts.xR[lk]) / (3.0 * std::min(pr.xR[lk], pr.xR[hk]));
        const scalar discErr = std::max(errD, errB);
        if (!(discErr <= rateBased::maxDiscretisationError))
        {
            std::ostringstream o;
            o << who << "the discretisation error measured on this bed, |x(" << M << ") - x(" << Mhalf
              << ")|/3 over the product's impurity = " << errD << " (distillate), " << errB
              << " (bottoms), exceeds " << rateBased::maxDiscretisationError << "; declare `segments "
              << static_cast<int>(std::ceil(M * std::sqrt(discErr / rateBased::maxDiscretisationError))) + 1
              << ";` or more.";
            throw std::runtime_error(o.str());
        }

        //  ---- the two sections, in transfer units and in ideal stages ------
        struct SectionReport { const char* name; scalar height, NOG, HOG, HOGfilms, HG, HL, lambda, stages, HETP; int m; };
        std::vector<SectionReport> sec;
        for (int s = 0; s < 2; ++s)
        {
            SectionReport r{s == 0 ? "rectifying" : "stripping", sections[s].height,
                            0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, sections[s].segments};
            std::vector<OperatingPoint> op;
            for (int k = bed.firstOf(s + 1) - 1; k >= bed.firstOf(s); --k)
            {
                const Mid mk = bed.mid(X, k);
                const scalar Pm = 0.5 * (Pface[k] + Pface[k + 1]);
                scalar ys = 0.0, slope = 0.0;
                (void)ystarAndSlope(normalised(mk.xm)[lk], Pm, mk.TLm, ys, slope);
                r.NOG += (at(k, lay.y() + lk) - mk.yin[lk]) / (ys - mk.ym[lk]);
                r.HG += profile_.columns["HG"][k] / r.m;
                r.HL += profile_.columns["HL"][k] / r.m;
                r.HOGfilms += profile_.columns["HOG"][k] / r.m;
                r.lambda += coef[k].m * mk.vm / mk.lm / r.m;
                if (op.empty()) op.push_back({at(k, lay.x() + lk), mk.yin[lk], Pface[k + 1]});
                op.push_back({mk.xin[lk], at(k, lay.y() + lk), Pface[k]});
            }
            r.HOG = r.height / r.NOG;
            r.stages = idealStages(op, [&](scalar x, scalar P)
            {
                scalar ys = 0.0, slope = 0.0;
                (void)ystarAndSlope(x, P, 0.5 * (pr.Tdrum + pr.TR), ys, slope);
                return ys;
            });
            r.HETP = r.height / r.stages;
            if (!std::isfinite(r.NOG) || !std::isfinite(r.stages))
                throw std::runtime_error(who + "the " + r.name + " section has no finite number of transfer"
                    " units or of ideal stages: its operating line touches the equilibrium curve (a pinch)."
                    "  Raise the reflux, or move the feed.");
            sec.push_back(r);
        }

        //  ---- closures -----------------------------------------------------
        scalar massGap = 0.0;
        for (std::size_t i = 0; i < n; ++i)
            massGap = std::max(massGap, std::abs(ps.F * ps.z[i] - pr.D * pr.xD[i] - pr.B * pr.xR[i]) / ps.F);
        const scalar totalGap = std::abs(ps.F - pr.D - pr.B) / ps.F;
        const columnInternal::ColumnEnthalpy surface{&thermo, Ptop, true};
        const scalar v0 = Vref * at(0, lay.v());
        const scalar hTop = hV(pr.xD, at(0, lay.TV()), Ptop), hDrum = hL(pr.xD, pr.Tdrum, Ptop);
        const scalar hBot = hL(pr.xR, pr.TR, Pbot);
        const scalar HF = columnInternal::feedEnthalpy(ps.state, ps.F, ps.T, ps.P, ps.z, thermo, surface);
        const scalar Qcond = v0 * (hDrum - hTop);
        const scalar Qreb  = pr.D * hDrum + pr.B * hBot - HF - Qcond;
        const scalar boil = pr.V * hV(pr.yR, pr.TR, Pbot);
        const scalar sump = Vref * at(M - 1, lay.l()) * hL(vecAt(M - 1, lay.x()), at(M - 1, lay.TL()), Pbot);
        const scalar QrebOwn = boil + pr.B * hBot - sump;

        //  ---- Report -------------------------------------------------------
        std::ostringstream rep;
        describeModel(rep, "one feed, two products",
            "partial reboiler = one ideal stage solved with the bed, at its bottom pressure; total condenser,"
            " reflux and distillate " + std::string(ps.Treflux > 0.0
                ? "at the declared refluxTemperature" : "at the bubble point")
            + " of the top vapour's composition at the declared top pressure");
        rep << std::setprecision(6)
            << "  specified: " << (ps.byReflux ? "reflux ratio " : "distillate ")
            << (ps.byReflux ? ps.R : kmolh(ps.D)) << (ps.byReflux ? "" : " kmol/h") << " and ";
        switch (ps.bottom)
        {
            case ProductSpec::Bottom::fromDistillate:
                rep << "distillate " << kmolh(ps.D) << " kmol/h (the reboiler's row is then the overall balance,"
                       " bottoms = feed - distillate = " << kmolh(ps.F - ps.D) << " kmol/h)"; break;
            case ProductSpec::Bottom::bottomsRate: rep << "bottoms " << kmolh(ps.bottomValue) << " kmol/h"; break;
            case ProductSpec::Bottom::boilupRatio: rep << "boil-up ratio V/B " << ps.bottomValue; break;
            case ProductSpec::Bottom::fFactor:
                rep << "F-factor of the reboiler's vapour " << ps.bottomValue << " (m/s)(kg/m3)^0.5"; break;
        }
        rep << ".  The purities are RESULTS: this is a bed of given height.\n"
            << "  feed '" << ps.feed << "': " << kmolh(ps.F) << " kmol/h at " << ps.T << " K, " << ps.P * 1.0e-5
            << " bar, " << kmolh(ps.FL) << " kmol/h liquid";
        if (ps.FL > 0.0) rep << " (x " << ps.x[lk] << ")";
        rep << " and " << kmolh(ps.FV) << " kmol/h vapour";
        if (ps.FV > 0.0) rep << " (y " << ps.y[lk] << ")";
        rep << ".\n    It enters " << ps.height << " m from the top, at the face between two sections: its liquid joins"
               " the liquid entering the stripping section,\n    its vapour the vapour entering the rectifying section,"
               " each at the feed's own enthalpy\n"
            << "  " << M << " segments (" << sec[0].m << " + " << sec[1].m << ", shared by height";
        if (M != Mdecl) rep << "; " << Mdecl << " declared, each section an even number and at least "
                            << rateBased::minSegments;
        rep << "); " << nUnknowns << " unknowns (" << B << " per segment, and the reboiler's " << n + 3
            << " padded to a block), block-tridiagonal: " << auditText()
            << "\n  outer passes on the " << M << "-segment solve: " << passes
            << "; Newton iterations over both solves " << newtonIts << "\n"
            << "  discretisation, MEASURED: x_D(" << lkName << ") " << std::setprecision(9) << pr.xD[lk] << " on "
            << M << " segments, " << halfProducts.xD[lk] << " on " << Mhalf << "; x_B(" << lkName << ") "
            << pr.xR[lk] << " / " << halfProducts.xR[lk] << ";\n    |difference|/3 over each product's impurity "
            << std::scientific << std::setprecision(2) << errD << " and " << errB << std::defaultfloat
            << " (largest dz/H_OG " << std::setprecision(4) << rMax << ")\n\n";
        profileTable(rep);

        rep << std::defaultfloat << "\n  THE TWO SECTIONS (N_OG = sum over the segments of (y_out - y_in)/(y* - y);"
               " H_OG = height/N_OG; ideal stages stepped on the computed operating line)\n"
            << "    section      height [m]     N_OG   H_OG [m]   H_G [m]   H_L [m]   lambda   ideal stages   HETP [m]\n"
            << std::fixed;
        for (const auto& r : sec)
            rep << "    " << std::left << std::setw(11) << r.name << std::right
                << std::setw(12) << std::setprecision(4) << r.height << std::setw(9) << std::setprecision(4) << r.NOG
                << std::setw(11) << r.HOG << std::setw(10) << r.HG << std::setw(10) << r.HL
                << std::setw(9) << r.lambda << std::setw(15) << r.stages << std::setw(11) << r.HETP << "\n";
        rep << "    by hand: H_OG = H_G + lambda H_L from the films, averaged over the segments, is "
            << sec[0].HOGfilms << " and " << sec[1].HOGfilms << " m;\n"
               "    HETP = H_OG ln(lambda)/(lambda - 1) with the mean lambda is "
            << hetpOf(sec[0].HOG, sec[0].lambda) << " and " << hetpOf(sec[1].HOG, sec[1].lambda)
            << " m.  The reboiler is one ideal stage more.\n\n"
            << "  PRODUCTS                 kmol/h        T [K]     x(" << lkName << ")   x(" << hkName << ")\n"
            << "    distillate       " << std::setw(12) << std::setprecision(4) << kmolh(pr.D) << std::setw(13)
            << std::setprecision(3) << pr.Tdrum << std::setw(13) << std::setprecision(6) << pr.xD[lk]
            << std::setw(12) << pr.xD[hk] << "\n"
            << "    bottoms          " << std::setw(12) << std::setprecision(4) << kmolh(pr.B) << std::setw(13)
            << std::setprecision(3) << pr.TR << std::setw(13) << std::setprecision(6) << pr.xR[lk]
            << std::setw(12) << pr.xR[hk] << "\n"
            << "    reflux ratio " << std::setprecision(4) << (v0 - pr.D) / pr.D << ", boil-up "
            << kmolh(pr.V) << " kmol/h (V/B " << pr.V / pr.B << ")\n"
            << "  material: feed - distillate - bottoms closes to " << std::scientific << std::setprecision(2)
            << totalGap << " of the feed, the worse component to " << massGap << "\n" << std::fixed
            << "  energy [kW]:  feed " << std::setprecision(4) << HF << "  + condenser " << Qcond << "  + reboiler "
            << Qreb << "\n             =  distillate " << pr.D * hDrum << "  + bottoms " << pr.B * hBot
            << "\n    the reboiler by its own envelope (boil-up + bottoms - liquid from the bed): " << QrebOwn
            << " kW" << (limitMode ? ", not comparable: the limit solves no energy balance" : "") << "\n";
        if (!limitMode)
            rep << "  equimolar counter-diffusion is NOT imposed: -N_" << hkName << "/N_" << lkName << " runs "
                << ratioMin << " .. " << ratioMax << "\n"
                << "  interface vs bulk temperatures: |T_I - T_V| <= " << dTvMax << " K, |T_L - T_I| <= "
                << dTlMax << " K\n";
        rep << std::defaultfloat
            << "=======================================================================================\n\n";
        std::cout << rep.str();

        //  ---- Publish ------------------------------------------------------
        produced_.clear();
        ProcessStream d, bott;
        d.name = "distillate"; d.F = pr.D; d.T = pr.Tdrum; d.P = Ptop; d.z = pr.xD; d.vf = 0.0; d.phasePinned = true;
        bott.name = "bottoms"; bott.F = pr.B; bott.T = pr.TR; bott.P = Pbot; bott.z = pr.xR; bott.vf = 0.0;
        bott.phasePinned = true;
        produced_.push_back(d);
        produced_.push_back(bott);
        kpis_.clear();
        packingKpis();
        kpis_["R"] = (v0 - pr.D) / pr.D;
        kpis_["D"] = pr.D;
        kpis_["B"] = pr.B;
        kpis_["V_boilup"] = pr.V;
        kpis_["boilupRatio"] = pr.V / pr.B;
        kpis_["x_D_LK"] = pr.xD[lk];
        kpis_["x_B_HK"] = pr.xR[hk];
        keyNames_ = {lkName, hkName};
        kpis_["T_top"] = at(0, lay.TV());
        kpis_["T_bottom"] = pr.TR;
        kpis_["Q_condenser_kW"] = Qcond;
        kpis_["Q_reboiler_kW"] = Qreb;
        kpis_["Q_reboiler_ownEnvelope_kW"] = QrebOwn;
        kpis_["discretisationError_est"] = discErr;
        for (const auto& r : sec)
        {
            const std::string t = std::string("_") + r.name;
            kpis_["N_OG" + t] = r.NOG;
            kpis_["H_OG" + t] = r.HOG;
            kpis_["lambda" + t] = r.lambda;
            kpis_["theoreticalStages" + t] = r.stages;
            kpis_["HETP" + t] = r.HETP;
            kpis_["height" + t] = r.height;
            kpis_["segments" + t] = r.m;
        }

        //  ---- The first law, classified ------------------------------------
        ClosureVariable cv;
        cv.balance  = "energy";
        cv.variable = "Q_reboiler_kW";
        cv.rule     = "Q_reboiler = D h_D + B h_B - F h_F - Q_condenser: the column's whole first law,"
                      " closed by the reboiler";
        cv.blindTo  = "the split between the two duties, and the content of the two film heat terms"
                      " (gamma_V, gamma_L): any film terms that satisfy the interface energy row close it";
        closures_.clear();
        if (limitMode)
            cv.note = "no second route: the limit `transferUnits` replaces the bed's energy rows by"
                      " bubble-point temperatures and equimolar counter-diffusion, so no energy balance"
                      " is solved inside the bed";
        else
        {
            cv.check = "the reboiler's own envelope on the solved bed: V_b h_V(y_b, T_b) + B h_L(x_B, T_b)"
                       " - L_bed h_L(x_bed, T_L,bed).  It agrees only if every segment's energy rows are solved"
                       " AND the feed entered at its own enthalpy (at the bed's instead, it fails by"
                       " F (h_F - h_bed))";
            cv.hasCheck   = true;
            cv.checkValue = QrebOwn;
            cv.gap        = Qreb - QrebOwn;
            //  1e-5 kW and 1e-9 of the envelope's terms (the full MESH's
            //  tolerance), plus what the Newton's own tolerance allows.
            cv.tolerance  = 1.0e-5 + 1.0e-9 * (std::abs(boil) + std::abs(pr.B * hBot) + std::abs(sump))
                          + 2.0 * M * rateBased::newtonTolerance * Vref * std::abs(lamRef);
            cv.mustAgree  = true;
            cv.verified   = std::abs(cv.gap) <= cv.tolerance;
            if (!cv.verified)
            {
                std::ostringstream m;
                m << std::scientific << std::setprecision(6) << "the reboiler's own envelope reads "
                  << QrebOwn << " kW against " << Qreb << " kW (gap " << cv.gap << " > " << cv.tolerance << ")";
                cv.note = m.str();
            }
        }
        closures_.push_back(cv);
        return 0;
    }

    //  ==== TOTAL REFLUX ====================================================
    const sVector y0 = vecAt(0, lay.y()), xBed = vecAt(M - 1, lay.x());
    const Ends fine = endsOf();
    const scalar Ttop = fine.Ttop, alpha = fine.alpha, xT = fine.xT, xB = fine.xB;
    const scalar Nt = fine.Nt, HETP = fine.HETP;
    const scalar discErr = std::abs(fine.HETP - half.HETP) / (3.0 * fine.HETP);

    //  Conservation: the reboiler's material balance is written by no row
    //  (the bed's rows imply it); measured here.
    scalar massGap = 0.0;
    for (std::size_t i = 0; i < n; ++i)
        massGap = std::max(massGap, std::abs(at(M - 1, lay.l()) * xBed[i] * Vref - reb.V * reb.y[i]) / reb.V);
    //  The first law at each end, on the streams' own surface.
    const scalar TLin0 = bubble(y0, Ptop, Ttop);
    const scalar Qcond = Vref * at(0, lay.v()) * (hL(y0, TLin0, Ptop) - hV(y0, at(0, lay.TV()), Ptop));
    const scalar QrebOwn = reb.V * hV(reb.y, reb.T, Pface[M])
                         - Vref * at(M - 1, lay.l()) * hL(xBed, at(M - 1, lay.TL()), Pface[M]);
    const scalar Qplug = -Qcond;     // nothing crosses the column's boundary

    if (!std::isfinite(HETP) || !std::isfinite(discErr))
        throw std::runtime_error(who + "the bed's HETP or its discretisation estimate is not a"
            " finite number (HETP " + std::to_string(HETP) + " m): the end compositions or the"
            " relative volatility are degenerate; no HETP is reported.");
    if (discErr > rateBased::maxDiscretisationError)
    {
        const int need = static_cast<int>(std::ceil(M * std::sqrt(discErr / rateBased::maxDiscretisationError))) + 1;
        std::ostringstream o;
        o << who << "the discretisation error measured on this bed, |HETP("
          << M << ") - HETP(" << Mhalf << ")|/3 = " << discErr << " of the HETP, exceeds "
          << rateBased::maxDiscretisationError << "; declare `segments " << need << ";` or more.";
        throw std::runtime_error(o.str());
    }

    //  ---- Report ---------------------------------------------------------
    std::ostringstream rep;
    describeModel(rep, "total reflux", "reboiler = equilibrium stage on the declared liquid at the bed's bottom pressure;"
                  " total condenser, the reflux the top vapour at its bubble point at the declared top pressure");
    rep << "  " << M << " segments of " << std::setprecision(4) << bed.dz() << " m; " << nUnknowns
        << " unknowns (" << B << " per segment), block-tridiagonal: "
        << auditText();
    rep << "\n  outer passes on the " << M << "-segment solve (coefficients and pressures"
           " re-evaluated on the converged segments): " << passes
        << "; Newton iterations over both solves " << newtonIts << "\n"
        << "  discretisation, MEASURED: HETP " << std::setprecision(9) << fine.HETP << " m on " << M
        << " segments, " << half.HETP << " m on " << Mhalf << "; reflux x " << fine.xT << " / " << half.xT
        << "; error estimate |difference|/3 = " << std::scientific << std::setprecision(2)
        << discErr << std::defaultfloat << " of the HETP (largest dz/H_OG " << std::setprecision(4) << rMax << ")\n\n";
    profileTable(rep);
    rep << std::defaultfloat << std::setprecision(6)
        << "\n  HETP (bed height / Fenske stages, alpha " << alpha << "): " << HETP << " m\n"
        << "  reflux x(" << thermo.comp(lk).name() << ") " << xT << ", liquid below the bed " << xB
        << ", reboiler " << xN[lk] << "\n"
        << "  material: the reboiler's balance (written by no row) closes to "
        << std::scientific << std::setprecision(2) << massGap << std::defaultfloat
        << " of the boil-up per component\n"
        << std::fixed << std::setprecision(4)
        << "  energy: condenser " << Qcond << " kW, reboiler by its own envelope " << QrebOwn
        << " kW, by the column's whole first law " << Qplug << " kW\n";
    if (!limitMode)
        rep << "  equimolar counter-diffusion is NOT imposed: -N_" << thermo.comp(hk).name()
            << "/N_" << thermo.comp(lk).name() << " runs " << ratioMin << " .. " << ratioMax
            << "; the vapour flow changes up the bed by V_top/V_bottom = "
            << at(0, lay.v()) * Vref / reb.V << "\n"
            << "  interface vs bulk temperatures: |T_I - T_V| <= " << dTvMax
            << " K, |T_L - T_I| <= " << dTlMax << " K\n";
    rep << std::defaultfloat;
    rep << "=======================================================================================\n\n";
    std::cout << rep.str();

    produced_.clear();
    kpis_.clear();
    kpis_["HETP"] = HETP;
    kpis_["theoreticalStages_bed"] = Nt;
    kpis_["alpha_mean"] = alpha;
    kpis_["x_reflux_LK"] = xT;
    kpis_["x_belowBed_LK"] = xB;
    kpis_["x_reboiler_LK"] = xN[lk];
    kpis_["T_top"] = Ttop;
    kpis_["T_bottom"] = reb.T;
    kpis_["V_boilup"] = reb.V;
    packingKpis();
    kpis_["Q_condenser_kW"] = Qcond;
    kpis_["Q_reboiler_kW"] = Qplug;
    kpis_["Q_reboiler_ownEnvelope_kW"] = QrebOwn;
    //  The material closure (round-off, ~1e-17) is PRINTED above and held by
    //  check_ratebased_segment; it is not a KPI, because a golden row of
    //  round-off pins nothing but the last bits of one platform.
    kpis_["discretisationError_est"] = discErr;
    kpis_["HETP_halfSegments"] = half.HETP;
    if (!limitMode)
    {
        kpis_["V_top_over_V_bottom"] = at(0, lay.v()) * Vref / reb.V;
    }

    //  ---- The first law, classified (RB-02, RB-05) -----------------------
    ClosureVariable cv;
    cv.balance  = "energy";
    cv.variable = "Q_reboiler_kW";
    cv.rule     = "Q_reboiler = -Q_condenser: nothing crosses the boundary of a"
                  " column at total reflux, so its whole first law closes on the reboiler";
    cv.blindTo  = "the split between the two duties -- the column's closure holds for any Q_condenser;"
                  " and the CONTENT of the two film energy terms (gamma_V, gamma_L, the film"
                  " heat-transfer coefficients): summed over the bed the check reduces to the"
                  " sum of the interface energy row, so any film terms that satisfy that row"
                  " close it (RB-02).  It fails on an unsolved energy row or an inconsistent"
                  " enthalpy pricing, never on wrong interface physics";
    closures_.clear();
    if (limitMode)
        cv.note = "no second route: the limit `transferUnits` replaces the bed's"
                  " energy rows by bubble-point temperatures and equimolar"
                  " counter-diffusion, so no energy balance is solved inside the bed";
    else
    {
        cv.check = "the reboiler's own envelope on the solved segments: V_b h_V(y_b, T_b)"
                   " - L_bed h_L(x_bed, T_L,bed); it agrees with -Q_condenser only if"
                   " every segment's vapour, liquid AND interface energy rows are solved."
                   "  It is an IDENTITY of those three rows summed over the bed (the"
                   " reference latent heat times the sum of the interface row), a test of"
                   " the solve and of the enthalpy pricing, not of the film energy terms";
        cv.hasCheck   = true;
        cv.checkValue = QrebOwn;
        cv.gap        = Qplug - QrebOwn;
        const scalar terms = std::abs(reb.V * hV(reb.y, reb.T, Pface[M]))
                           + std::abs(Vref * at(M - 1, lay.l()) * hL(xBed, at(M - 1, lay.TL()), Pface[M]));
        //  1e-5 kW and 1e-9 of the envelope's terms (the full MESH's
        //  tolerance), plus what the Newton's own tolerance allows: two
        //  energy rows per segment, each at most newtonTol V_ref lambda_ref.
        cv.tolerance  = 1.0e-5 + 1.0e-9 * terms + 2.0 * M * rateBased::newtonTolerance * Vref * std::abs(lamRef);
        cv.mustAgree  = true;
        cv.verified   = std::abs(cv.gap) <= cv.tolerance;
        if (!cv.verified)
        {
            std::ostringstream m;
            m << std::scientific << std::setprecision(6) << "the reboiler's own envelope reads "
              << QrebOwn << " kW against " << Qplug << " kW (gap " << cv.gap << " > "
              << cv.tolerance << ")";
            cv.note = m.str();
        }
    }
    closures_.push_back(cv);
    (void)verbosity;
    return 0;
}

} // namespace Choupo
