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

#include "unitOperations/distillation/ColumnDecanter.H"

#include <algorithm>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <limits>
#include <sstream>
#include <stdexcept>
#include <vector>

#include "core/InfeasibleTrial.H"
#include "thermo/ThermoPackage.H"
#include "thermo/phase/LiquidPhase.H"
#include "thermo/phase/Phase.H"
#include "solver/StabilityTest.H"
#include "unitOperations/distillation/ColumnLiquidStability.H"
#include "unitOperations/flash/IsothermalFlash.H"

namespace Choupo::columnDecanter {

//  THE ONE PLACE THE DECANTER'S OWN PACKAGE IS OPENED.  `ll` is the package of the
//  liquid-liquid split: spec.world when the case declared one, the column's otherwise.
//  This file calls only the isothermal flash kernel, activityCoefficients and the
//  tangent-plane test on it; it prices no enthalpy and no stage.
struct WorldAccess
{
    static void set(World& w, const ThermoPackage* p, const std::string& v) { w.package_ = p; w.variant_ = v; }
    static const ThermoPackage& ll(const ThermoPackage& column, const Spec& spec)
    { return spec.world.package_ ? *spec.world.package_ : column; }
};


Spec read(const DictPtr& cd, const std::string& unit, const ThermoPackage& column,
          const ThermoPackage* own, const std::string& variant)
{
    const std::string who = "DistillationColumn '" + unit + "': `condenser { type decanter; }`";
    Spec s;
    if (cd->found("thermo") && !own)
        throw std::runtime_error(who + ": `thermo ...;` names a property variant for the decanter, and"
            " no package was built for it: the key takes the NAME of a variant declared under"
            " `variants { }` of constant/thermoPhysPropDict (`thermo <name>;`), in a steady flowsheet"
            " run with the property database.");
    if (own)
    {
        bool same = own->n() == column.n();
        for (std::size_t i = 0; same && i < column.n(); ++i)
            same = own->comp(i).name() == column.comp(i).name();
        if (!same)
            throw std::runtime_error(who + ": variant '" + variant + "' does not list the column's"
                " components in the same order; the decanter splits the column's own mixture.");
        WorldAccess::set(s.world, own, variant);
    }
    s.declared = true;
    if (!cd->found("T"))
        throw std::runtime_error(who + " needs the decanter temperature: `T 313.15 K;`"
            " (the condensate is cooled to it and split there).");
    s.T = cd->lookupScalar("T", Dims::temperature);
    if (!(s.T > 0.0))
        throw std::runtime_error(who + ": `T` must be a positive temperature.");
    if (!cd->found("reflux"))
        throw std::runtime_error(who + " needs `reflux organic;` or"
            " `reflux aqueous;`: which layer the column takes back whole.");
    std::string word;
    bool isWord = true;
    try { word = cd->lookupWord("reflux"); } catch (const std::exception&) { isWord = false; }
    if (isWord)
    {
        if (word == "organic")      { s.word = "organic"; s.fOrg = 1.0; s.fAq = 0.0; }
        else if (word == "aqueous") { s.word = "aqueous"; s.fOrg = 0.0; s.fAq = 1.0; }
        else
            throw std::runtime_error(who + ": `reflux " + word + ";` is not known."
                "  Accepted: organic, aqueous.");
    }
    else
        throw std::runtime_error(who + ": `reflux ( fOrganic fAqueous );` is not built: a share of EACH"
            " layer refluxed leaves a distillate that is two liquids, and this column publishes one"
            " liquid per product.  Write `reflux organic;` or `reflux aqueous;` (the whole layer"
            " returns, the whole other layer is the distillate).");

    //  THE OTHER LAYER'S RETURN POLICY (decanter-split): a block named after a layer.
    s.returnTWhole = s.T;  s.returnTSplit = s.T;
    const auto returnT = [&](const DictPtr& b, const std::string& layer) -> scalar
    {
        const scalar Tr = b->lookupScalar("returnT", Dims::temperature);
        if (!(Tr >= s.T))
            throw std::runtime_error(who + ": `" + layer + " { returnT; }` (" + std::to_string(Tr)
                + " K) is below the decanter temperature (" + std::to_string(s.T) + " K): the return"
                " is HEATED on its way back, never cooled below the decanter.");
        s.hasReturnT = true;
        return Tr;
    };
    if (cd->found(s.word))
    {
        const DictPtr b = cd->subDict(s.word);
        if (b->found("reflux") || b->found("product"))
            throw std::runtime_error(who + ": `reflux " + s.word + ";` already says the " + s.word
                + " layer returns WHOLE; its block takes `returnT` only.  The share or the product is"
                " declared for the other layer: `" + s.other() + " { reflux <fraction>; }` or `"
                + s.other() + " { product <flow>; }`.");
        if (b->found("returnT")) s.returnTWhole = returnT(b, s.word);
    }
    if (cd->found(s.other()))
    {
        const std::string o = s.other();
        const DictPtr b = cd->subDict(o);
        const bool hasF = b->found("reflux"), hasP = b->found("product");
        if (hasF && hasP)
            throw std::runtime_error(who + ": `" + o + " { reflux; product; }` declares the same"
                " degree of freedom twice.  Write the share returned OR the layer's product.");
        if (hasF)
        {
            std::string w2;
            bool word2 = true;
            try { w2 = b->lookupWord("reflux"); } catch (const std::exception&) { word2 = false; }
            bool number = false;
            scalar f = 0.0;
            if (word2 && w2 != "none" && w2 != "all")
            {
                try { std::size_t pos = 0; f = std::stod(w2, &pos); number = (pos == w2.size()); }
                catch (const std::exception&) { number = false; }
                if (!number)
                    throw std::runtime_error(who + ": `" + o + " { reflux " + w2 + "; }` is not known."
                        "  Accepted: none, or a fraction between 0 and 1.");
            }
            else if (!word2) { f = b->lookupScalar("reflux"); number = true; }
            if ((word2 && w2 == "all") || (number && f >= 1.0))
                throw std::runtime_error(who + ": `" + o + " { reflux all; }` with `reflux " + s.word
                    + ";` returns BOTH layers whole: a total-reflux column with no distillate, which"
                    " `distillateRate` contradicts.  Declare a fraction below 1.");
            if (number && f < 0.0)
                throw std::runtime_error(who + ": `" + o + " { reflux; }` must be a fraction between 0 and 1.");
            if (number && f > 0.0) { s.mode = Spec::SplitMode::fraction;  s.phi = f; }
        }
        if (hasP)
        {
            s.product = b->lookupScalar("product", Dims::molarFlow);
            if (!(s.product > 0.0))
                throw std::runtime_error(who + ": `" + o + " { product; }` must be a positive molar flow.");
            s.mode = Spec::SplitMode::product;
        }
        if (b->found("returnT"))
        {
            if (!s.mixedReflux())
                throw std::runtime_error(who + ": `" + o + " { returnT; }` heats a recycle that does not"
                    " exist: none of the " + o + " layer returns.  Declare `reflux <fraction>;` or"
                    " `product <flow>;` in the same block, or remove `returnT`.");
            s.returnTSplit = returnT(b, o);
        }
    }
    return s;
}

const ActivityModel* rowsActivity(const ThermoPackage& column, const Spec& spec)
{
    const ThermoPackage& thermo = WorldAccess::ll(column, spec);
    const auto liq = thermo.phasesOfType("liquid");
    if (!liq.empty())
        if (const auto* lp = dynamic_cast<const LiquidPhase*>(&thermo.phase(liq[0])))
            return &lp->activity();
    return nullptr;
}

int checkDistillate(const std::string& unit, const ThermoPackage& column, const Spec& spec,
                    scalar P_bar, scalar T, const sVector& x, int verbosity)
{
    const int rc = columnLiquidStability::checkProduct(unit, WorldAccess::ll(column, spec),
                                                       P_bar, T, x, "distillate");
    if (rc == 0 && spec.world.declared() && verbosity >= 1)
        std::cout << "  [decanter] the distillate was judged ONE stable liquid on variant '"
                  << spec.world.variant() << "' (the world that split it) and leaves priced on the"
                     " column's own surface; the column's package was not asked whether it would"
                     " split it again.\n";
    return rc;
}

void announceRefluxBoundary(const std::string& unit, const ThermoPackage& column, const Spec& spec,
                            scalar P_bar, scalar T1, const sVector& xReflux, int verbosity)
{
    if (!spec.world.declared() || verbosity < 1 || xReflux.size() != column.n()) return;
    const auto liq = column.phasesOfType("liquid");
    if (liq.empty() || column.hasReactiveEquilibrium()) return;
    auto tm = [&](scalar T) -> double
    {
        solver::StabilityStarts st;
        st.binaryMidpoints = true;
        try { return solver::michelsenTPD(column.phase(liq[0]), T, P_bar, xReflux, -1.0e-3, 100, 1.0e-6, st).tmMin; }
        catch (const std::exception&) { return std::numeric_limits<double>::quiet_NaN(); }
    };
    const double a = tm(spec.T), b = tm(T1);
    std::ostringstream m;
    m << std::setprecision(4) << "  [decanter] MODEL-BOUNDARY STEP in '" << unit << "': the reflux leaves the decanter"
      << " saturated per variant '" << spec.world.variant() << "' (T = " << spec.T << " K) and enters stage 1 (T = "
      << T1 << " K) under the column's own surface; that surface's tangent-plane distance of the reflux is tm = "
      << a << " at the decanter T and " << b << " at stage 1's T ("
      << ((a < 0.0 || b < 0.0) ? "negative: the column's surface takes the reflux for an unstable ONE liquid, a step the two surfaces do not close"
                               : "non-negative: stable as ONE liquid on the column's surface, a small step")
      << ").  Announced, not corrected.\n";
    std::cout << m.str();
}

scalar wholeShare(const Spec& spec, scalar R, scalar wOrg)
{
    const scalar wW = (spec.word == "organic") ? wOrg : 1.0 - wOrg;
    if (spec.mode == Spec::SplitMode::fraction)
        return wW / (wW + spec.phi * (1.0 - wW));
    if (spec.mode == Spec::SplitMode::product)
        return wW * (R + 1.0) / R;             // condensate (R+1) D, reflux R D
    return 1.0;
}

scalar refluxRatioOf(const Spec& spec, scalar wOrg)
{
    const scalar wW = (spec.word == "organic") ? wOrg : 1.0 - wOrg;
    if (spec.mode == Spec::SplitMode::fraction)
        return (wW + spec.phi * (1.0 - wW)) / ((1.0 - spec.phi) * (1.0 - wW));
    if (spec.mode == Spec::SplitMode::product)
        return spec.Rspec;
    return wW / (1.0 - wW);
}

Result split(const ThermoPackage& column, const Spec& spec, scalar P_Pa,
             const sVector& zin, scalar C, scalar Lr)
{
    const ThermoPackage& thermo = WorldAccess::ll(column, spec);
    Result r;
    sVector z = zin;
    { scalar s = 0.0; for (auto v : z) s += v; if (s > 0.0) for (auto& v : z) v /= s; }
    r.xOrg = z; r.xAq = z; r.xAlpha = z; r.xBeta = z; r.xReflux = z;

    if (thermo.phasesOfType("liquid").size() < 2)
        throw std::runtime_error("the decanter splits the condensate with the liquid-liquid"
            " flash, which needs TWO named liquid phases in thermoPhysPropDict"
            " (`formulation gammaGamma; liquidPhases ( {name waterRich;} {name organicRich;} );`"
            " with a vapour block); this package declares "
            + std::to_string(thermo.phasesOfType("liquid").size()) + ".");
    const std::size_t iW = thermo.findAqueousSolvent();
    if (iW >= thermo.n())
        throw std::runtime_error("`reflux organic|aqueous` names the aqueous liquid as the one"
            " richer in the aqueous solvent `" + thermo.aqueousSolventName() + "`, and this package has none.");

    FlashInput in;
    in.F = 1.0; in.T = spec.T; in.P = P_Pa; in.z = z;
    FlashOptions opts;
    opts.phaseSet  = PhaseSet::LL;
    opts.verbosity = 0;
    const auto sol = IsothermalFlash::solveCore(in, thermo, opts);

    if (sol.converged && sol.liquidLiquid)
    {
        r.split  = true;
        r.xAlpha = sol.x;
        r.xBeta  = sol.y;
        const scalar bBeta = sol.V_over_F;
        bool alphaIsAq = true;
        if (iW != static_cast<std::size_t>(-1)) alphaIsAq = sol.x[iW] >= sol.y[iW];
        r.xAq  = alphaIsAq ? sol.x : sol.y;
        r.xOrg = alphaIsAq ? sol.y : sol.x;
        r.wAq  = alphaIsAq ? 1.0 - bBeta : bBeta;
        r.wOrg = 1.0 - r.wAq;
    }

    if (!r.split)
    {
        r.xReflux = z;           // one liquid: a total condenser
        r.feasible = false;      // no layer to return (the column words it by the declared mode)
        r.why = "the condensate is one liquid at the decanter T";
        return r;
    }

    //  THE WHOLE CHOSEN LAYER REFLUXES AND THE WHOLE OTHER LAYER IS THE DISTILLATE: the
    //  decanter fixes the reflux, so R is a RESULT (R = w_chosen / w_other, found by the
    //  column's outer iteration), never a specification.
    r.xReflux = (spec.word == "organic") ? r.xOrg : r.xAq;
    if (spec.mixedReflux() && C > Lr && Lr > 0.0)
    {
        //  decanter-split: the reflux is the whole layer plus the returned share of the other.
        const sVector& xW = (spec.word == "organic") ? r.xOrg : r.xAq;
        const sVector& xS = (spec.word == "organic") ? r.xAq  : r.xOrg;
        r.aW = wholeShare(spec, Lr / (C - Lr), r.wOrg);
        for (std::size_t i = 0; i < z.size(); ++i)
            r.xReflux[i] = r.aW * xW[i] + (1.0 - r.aW) * xS[i];
        //  THE ONE HOME OF THE TEST (C566 S13b): the declared layer can supply the reflux flow
        //  when the whole share it implies is at most 1.  The column reads it and refuses only
        //  on a converged state.
        if (spec.mode == Spec::SplitMode::product && r.aW > 1.0 + 1.0e-9)
        {
            r.feasible = false;
            r.why = "the declared product is larger than the layer the condensate makes";
        }
    }
    return r;
}

scalar closure(const ThermoPackage& column, const Spec& spec, const Result& r)
{
    if (!r.split) return 0.0;
    const ThermoPackage& thermo = WorldAccess::ll(column, spec);
    const scalar T = spec.T;
    const auto liq = thermo.phasesOfType("liquid");
    const auto gA = thermo.phase(liq[0]).activityCoefficients(T, r.xAlpha);
    const auto gB = thermo.phase(liq[1]).activityCoefficients(T, r.xBeta);
    scalar m = 0.0;
    for (std::size_t i = 0; i < r.xAlpha.size(); ++i)
        if (r.xAlpha[i] > 1.0e-14 && r.xBeta[i] > 1.0e-14)
            m = std::max(m, std::abs(std::log(gA[i] * r.xAlpha[i]) - std::log(gB[i] * r.xBeta[i])));
    return m;
}

Trial unpack(const Spec& spec, std::size_t n, const sVector& u, std::size_t off,
             const sVector& y1, scalar s)
{
    Trial t;
    t.R = u[off];
    t.w = u[off + 1];
    t.xOrg.assign(n, 0.0);  t.xAq.assign(n, 0.0);
    scalar so = 0.0, sa = 0.0;
    for (std::size_t i = 0; i + 1 < n; ++i)
    {
        t.xOrg[i] = u[off + 2 + i];            so += t.xOrg[i];
        t.xAq[i]  = u[off + 2 + (n - 1) + i];  sa += t.xAq[i];
    }
    t.xOrg[n - 1] = 1.0 - so;
    t.xAq[n - 1]  = 1.0 - sa;
    sVector yy = y1;
    scalar sy = 0.0;
    for (auto& v : yy) { v = std::max<scalar>(v, 0.0); sy += v; }
    if (sy > 0.0) for (auto& v : yy) v /= sy;
    const sVector& lay = (spec.word == "organic") ? t.xOrg : t.xAq;
    t.xReflux.assign(n, 0.0);
    if (spec.mixedReflux())
    {
        const sVector& oth = (spec.word == "organic") ? t.xAq : t.xOrg;
        t.aW = wholeShare(spec, t.R, t.w);
        for (std::size_t i = 0; i < n; ++i)
            t.xReflux[i] = (1.0 - s) * yy[i] + s * (t.aW * lay[i] + (1.0 - t.aW) * oth[i]);
        return t;
    }
    for (std::size_t i = 0; i < n; ++i) t.xReflux[i] = (1.0 - s) * yy[i] + s * lay[i];
    return t;
}

sVector rows(const ThermoPackage& column, const Spec& spec, const Trial& t, const sVector& y1,
             scalar s, const Trial* frozen)
{
    const ThermoPackage& thermo = WorldAccess::ll(column, spec);
    const std::size_t n = thermo.n();
    const auto liq = thermo.phasesOfType("liquid");
    const auto gO = thermo.phase(liq[0]).activityCoefficients(spec.T, t.xOrg);
    const auto gA = thermo.phase(liq[0]).activityCoefficients(spec.T, t.xAq);
    sVector g(2 * n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
    {
        if (spec.isAbsent(i)) { g[i] = t.xOrg[i] - t.xAq[i];  continue; }   // C732
        const scalar ao = gO[i] * t.xOrg[i], aa = gA[i] * t.xAq[i];
        if (!(ao > 0.0) || !(aa > 0.0))
            throw InfeasibleTrial("decanter: a layer trial has gamma x <= 0 for '"
                                  + thermo.comp(i).name() + "' (infeasible trial)");
        g[i] = std::log(ao) - std::log(aa);
    }
    for (std::size_t i = 0; i + 1 < n; ++i)
        g[n + i] = y1[i] - t.w * t.xOrg[i] - (1.0 - t.w) * t.xAq[i];
    scalar lever = (spec.word == "organic") ? t.R * (1.0 - t.w) - t.w
                                            : t.R * t.w - (1.0 - t.w);
    if (spec.mode == Spec::SplitMode::fraction)
    {
        const scalar wW = (spec.word == "organic") ? t.w : 1.0 - t.w;
        lever = t.R * (1.0 - spec.phi) * (1.0 - wW) - (wW + spec.phi * (1.0 - wW));
    }
    else if (spec.mode == Spec::SplitMode::product)
        lever = t.R - spec.Rspec;
    g[2 * n - 1] = lever;
    if (frozen && s < 1.0)
    {
        for (std::size_t k = 0; k < 2 * n; ++k) g[k] *= s;
        for (std::size_t i = 0; i + 1 < n; ++i)
        {
            g[i]     += (1.0 - s) * (t.xOrg[i] - frozen->xOrg[i]);
            g[n + i] += (1.0 - s) * (t.xAq[i]  - frozen->xAq[i]);
        }
        g[n - 1]     += (1.0 - s) * (t.w - frozen->w);
        g[2 * n - 1] += (1.0 - s) * (t.R - frozen->R);
    }
    return g;
}

void pack(const Result& r, scalar R, sVector& u, std::size_t off)
{
    const std::size_t n = r.xOrg.size();
    u[off] = R;
    u[off + 1] = r.wOrg;
    for (std::size_t i = 0; i + 1 < n; ++i)
    {
        u[off + 2 + i]           = r.xOrg[i];
        u[off + 2 + (n - 1) + i] = r.xAq[i];
    }
}

Seed heterogeneousSeed(const ThermoPackage& column, const Spec& spec, scalar P_Pa,
                       const sVector& zOverall)
{
    const ThermoPackage& decanter = WorldAccess::ll(column, spec);
    Seed sd;
    sVector z = zOverall;
    { scalar s = 0.0; for (auto v : z) s += v; if (s > 0.0) for (auto& v : z) v /= s; }
    //  Route 1: the heterogeneous vapour from the three-phase flash.  The vapour of a
    //  three-phase state does not depend on where the overall composition sits inside its
    //  triangle, so a handful of overall compositions are tried (the feed, the equimolar
    //  mixture, each pair's midpoint) and the first that shows three phases while heated
    //  from the decanter T gives the condensate.
    //  C732: the SYNTHETIC candidates (equimolar, pairs, blends) are built over the components
    //  that can form a layer: a solute of a mixed-solvent Henry group (a dissolved gas, C729)
    //  is never a rich end, and a blend that hands it 1/n of the moles makes every candidate a
    //  vapour at the decanter T, so no candidate is "two liquids" until the pure pairs, and the
    //  start then drops every third component (the nitrobenzene of anilineDewatering01 went to
    //  0 and its decanter rows had gamma x = 0 at the seed).  With no group `formers` is every
    //  component and the candidates are the ones built before, number for number.  The feed
    //  candidate keeps its solutes as they are.
    std::vector<std::size_t> formers;
    for (std::size_t i = 0; i < z.size(); ++i)
        if (!column.isMixedHenrySolute(i) && !decanter.isMixedHenrySolute(i)) formers.push_back(i);
    if (formers.empty()) for (std::size_t i = 0; i < z.size(); ++i) formers.push_back(i);
    const scalar nf = static_cast<scalar>(formers.size());
    sVector equi(z.size(), 0.0);
    for (std::size_t i : formers) equi[i] = 1.0 / nf;
    std::vector<sVector> cands{ z, equi };
    //  pair mixtures lightly blended with the equimolar one first (they keep every component
    //  in the seed, which a ternary needs), then the pure pairs.
    for (scalar blend : {0.3, 0.0})
        for (std::size_t ia = 0; ia < formers.size(); ++ia)
            for (std::size_t ib = ia + 1; ib < formers.size(); ++ib)
                for (scalar f : {0.5, 0.75, 0.25, 0.9, 0.1})
                {
                    sVector c(z.size(), 0.0);  c[formers[ia]] = f;  c[formers[ib]] = 1.0 - f;
                    for (std::size_t i : formers) c[i] = (1.0 - blend) * c[i] + blend / nf;
                    cands.push_back(c);
                }
    //  One flash of the candidate at T: 0 = two liquids, 1 = three phases (vapour in `v`),
    //  2 = vapour + one liquid (vapour in `v`), -1 = nothing usable.
    //  `world` names the ROLE: the decanter's package for "two liquids at the decanter T",
    //  the column's for the heating scan (the vapour the stages would send overhead).
    const auto flashAt = [&](const ThermoPackage& world, const sVector& zc, scalar T, sVector& v) -> int
    {
        try
        {
            FlashInput in;
            in.F = 1.0; in.T = T; in.P = P_Pa; in.z = zc;
            FlashOptions opts;
            opts.phaseSet  = PhaseSet::VLLE;
            opts.verbosity = 0;
            const auto sol = IsothermalFlash::solveCore(in, world, opts);
            if (!sol.converged) return -1;
            if (sol.threePhase && !sol.xVapor.empty()) { v = sol.xVapor; return 1; }
            if (sol.liquidLiquid) return 0;
            if (sol.V_over_F > 0.0 && sol.V_over_F < 1.0 && !sol.y.empty()) { v = sol.y; return 2; }
            return -1;
        }
        catch (const std::exception&) { return -1; }
    };
    for (const auto& zc : cands)
    {
        if (sd.ok) break;
        sVector v;
        if (flashAt(decanter, zc, spec.T, v) != 0) continue;           // not two liquids at the decanter T
        scalar Tlo = spec.T, Thi = 0.0;
        int kind = -1;
        for (scalar T = spec.T + 1.0; T <= spec.T + 120.0; T += 1.0)
        {
            kind = flashAt(column, zc, T, v);
            if (kind == 1 || kind == 2) { Thi = T; break; }
            if (kind == 0) Tlo = T;
        }
        if (Thi <= 0.0) continue;
        //  The three-phase state is an invariant (binary at fixed P) or a narrow window
        //  (ternary): bisect to the edge where the second liquid disappears; the vapour just
        //  above it is the heterogeneous vapour.
        for (int it = 0; it < 40 && kind != 1 && Thi - Tlo > 1.0e-6; ++it)
        {
            const scalar Tm = 0.5 * (Tlo + Thi);
            sVector vm;
            const int km = flashAt(column, zc, Tm, vm);
            if (km == 0) Tlo = Tm;
            else if (km == 1 || km == 2) { Thi = Tm; v = vm; kind = km; }
            else break;
        }
        //  C732: a group solute the column is fed but this candidate did not carry (a
        //  synthetic one) is put back in the condensate at its feed fraction: it leaves
        //  overhead, so the feed fraction is a lower bound of its share, and a layer start
        //  without it has gamma x = 0 in the decanter rows (an infeasible seed).  A start only.
        {
            bool added = false;
            for (std::size_t i = 0; i < z.size() && i < v.size(); ++i)
                if (z[i] > 0.0 && !(v[i] > 0.0)
                    && (column.isMixedHenrySolute(i) || decanter.isMixedHenrySolute(i)))
                { v[i] = z[i];  added = true; }
            if (added)
            {
                scalar sv = 0.0;
                for (auto q : v) sv += q;
                for (auto& q : v) q /= sv;
            }
        }
        sd.yCond = v;  sd.Tvlle = Thi;
        sd.layers = split(column, spec, P_Pa, sd.yCond, 1.0, 1.0);
        if (sd.layers.split)
        {
            sd.ok = true;
            sd.how = std::string(kind == 1 ? "the three-phase (VLLE) flash" : "the edge of the two-liquid region")
                     + " at " + std::to_string(Thi) + " K gives the heterogeneous vapour";
        }
    }
    //  Route 2: the overall composition itself, if it is inside the gap at the decanter T.
    if (!sd.ok)
    {
        sd.yCond = z;
        sd.layers = split(column, spec, P_Pa, z, 1.0, 1.0);
        if (sd.layers.split)
        {
            sd.ok = true;
            sd.how = "the overall composition is itself two liquids at the decanter T";
        }
    }
    if (sd.ok)
        sd.R = (spec.word == "organic") ? sd.layers.wOrg / sd.layers.wAq
                                        : sd.layers.wAq / sd.layers.wOrg;
    if (sd.ok && spec.mixedReflux()) sd.R = refluxRatioOf(spec, sd.layers.wOrg);
    return sd;
}

void print(const ThermoPackage& column, const Spec& spec, scalar P_Pa,
           const Result& r, scalar C, scalar Lr, scalar D, const sVector& xDist)
{
    const ThermoPackage& thermo = column;      // names only; the closure below picks the split's world
    const std::size_t n = thermo.n();
    if (spec.world.declared())
        std::cout << "\n  [decanter] property world: variant '" << spec.world.variant() << "' of the property"
                     " dictionary decides the split; the stages and every enthalpy are the column's.";
    std::cout << "\n  [decanter] T = " << std::fixed << std::setprecision(2) << spec.T
              << " K,  P = " << std::setprecision(4) << P_Pa / 1.0e5 << " bar,  condensate "
              << std::setprecision(4) << C * 3600.0 << " kmol/h\n";
    if (!r.split)
    {
        std::cout << "  [decanter] the condensate is ONE liquid at the decanter temperature:"
                     " the decanter behaves as a total condenser (reflux = distillate"
                     " composition).\n";
        return;
    }
    const auto line = [&](const char* nm, const sVector& x, scalar w)
    {
        std::cout << "    " << std::left << std::setw(8) << nm << std::right << " fraction "
                  << std::setprecision(6) << w << "  x = (";
        for (std::size_t i = 0; i < n; ++i)
            std::cout << (i ? ", " : "") << thermo.comp(i).name() << " " << std::setprecision(6) << x[i];
        std::cout << ")\n";
    };
    line("organic", r.xOrg, r.wOrg);
    line("aqueous", r.xAq, r.wAq);
    if (spec.byParts())
    {
        //  decanter-split: what each layer did, in flows.
        const std::string o = spec.other();
        const scalar wW  = (spec.word == "organic") ? r.wOrg : r.wAq;
        const scalar LW  = wW * C, LS = (1.0 - wW) * C;
        const scalar ret = std::max<scalar>(LS - D, 0.0);
        std::cout << "    " << spec.word << " layer  " << std::setprecision(4) << LW * 3600.0
                  << " kmol/h, ALL returned to the column at " << std::setprecision(2)
                  << spec.returnTWhole << " K\n"
                  << "    " << o << " layer  " << std::setprecision(4) << LS * 3600.0 << " kmol/h: "
                  << D * 3600.0 << " kmol/h leaves as the distillate, " << ret * 3600.0
                  << " kmol/h (" << std::setprecision(6) << (LS > 0.0 ? ret / LS : 0.0)
                  << " of the layer) returns";
        if (ret > 0.0) std::cout << " at " << std::setprecision(2) << spec.returnTSplit << " K";
        std::cout << "\n";
        if (spec.mode == Spec::SplitMode::fraction)
            std::cout << "    policy   `" << o << " { reflux " << std::setprecision(6) << spec.phi
                      << "; }`: the returned share is DECLARED; it replaces the row R (1 - w) = w,"
                         " and R is a result\n";
        else if (spec.mode == Spec::SplitMode::product)
            std::cout << "    policy   `" << o << " { product; }` + `refluxRatio`: the product and R are"
                         " DECLARED; the returned share of the layer is a result\n";
        std::cout << "    reflux   " << std::setprecision(4) << Lr * 3600.0 << " kmol/h in all ("
                  << std::setprecision(6) << r.aW << " of it the " << spec.word << " layer);  reflux ratio R = "
                  << std::setprecision(8) << Lr / D << "  (reflux / distillate; the lever ratio of the"
                     " layers alone is " << wW / (1.0 - wW) << ")\n";
    }
    else
    std::cout << "    reflux   the whole " << spec.word << " layer, " << std::setprecision(4)
              << Lr * 3600.0 << " kmol/h returned; the whole other layer is the distillate, "
              << D * 3600.0 << " kmol/h\n"
              << "    reflux ratio R = " << std::setprecision(8) << Lr / D
              << "  (a RESULT of the decanter, not a specification)\n";
    std::cout << "    distillate x = (";
    for (std::size_t i = 0; i < n; ++i)
        std::cout << (i ? ", " : "") << thermo.comp(i).name() << " " << std::setprecision(6) << xDist[i];
    std::cout << ")\n";
    std::cout << "    LL closure max|ln(gamma x)_I - ln(gamma x)_II| = " << std::scientific
              << std::setprecision(3) << closure(column, spec, r) << "\n"
              << std::defaultfloat;
}

}
