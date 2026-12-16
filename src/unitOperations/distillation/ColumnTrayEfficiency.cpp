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

//  C734 S1: the efficiency block reader, the per-tray kernel inputs and the
//  outer loop, moved VERBATIM out of ColumnTotalReflux.cpp so the full MESH
//  calls the same code.

#include "unitOperations/distillation/ColumnTrayEfficiency.H"
#include <algorithm>
#include <functional>
#include <cmath>
#include <iomanip>
#include <stdexcept>
#include <limits>
#include <sstream>
#include "solver/Wegstein.H"

namespace Choupo
{
namespace columnTrayEfficiency
{

Spec readSpec(const DictPtr& operDict, const ThermoPackage& thermo,
              const std::string& unit, std::size_t n, bool hasHyd,
              const TrayHydraulics::Geometry& geo, scalar A_T, bool allowPseudoBinary)
{
    //  ---- The efficiency: declared (default 1) or computed ------------
    const bool declaredE = operDict->found("murphreeEfficiency");
    const bool computedE = operDict->found("efficiency");
    if (declaredE && computedE)
        throw std::runtime_error("DistillationColumn '" + unit + "': declare"
            " `murphreeEfficiency` OR compute it with `efficiency { model ...; }`,"
            " not both.");
    const scalar Edecl = operDict->lookupScalarOrDefault("murphreeEfficiency", 1.0);
    if (!(Edecl > 0.0))
        throw std::runtime_error("DistillationColumn: murphreeEfficiency must be "
            "POSITIVE -- a tray that transfers nothing is not a tray");

    std::size_t lk = 0, hk = 1;
    bool pseudo = false;
    bool entrainment = false;
    std::string spec_note;
    TrayEfficiency::Geometry tg;
    TrayEfficiency::Model effModel = TrayEfficiency::Model::AIChE;
    std::string effModelName = "AIChE";
    if (computedE)
    {
        auto ed = operDict->subDict("efficiency");
        const std::string model = ed->lookupWordOrDefault("model", "AIChE");
        if (model == "AIChE")            effModel = TrayEfficiency::Model::AIChE;
        else if (model == "ChanFair")    effModel = TrayEfficiency::Model::ChanFair;
        else if (model == "SyedaChuang") effModel = TrayEfficiency::Model::SyedaChuang;
        else
            throw std::runtime_error("DistillationColumn '" + unit + "': "
                + registryRefusal::message("tray efficiency model", model,
                    {"AIChE", "ChanFair", "SyedaChuang"}, "Accepted"));
        effModelName = model;
        if (n != 2 && !allowPseudoBinary)
            throw std::runtime_error("DistillationColumn '" + unit + "': the "
                + model + " tray efficiency is implemented for a BINARY at total reflux (its report is Fenske's, with one alpha"
                " and one key pair); this package has " + std::to_string(n) + " components.  The full MESH"
                " (`model fullMESH;`) computes it on a pseudo-binary of two declared keys.");
        if (!hasHyd || !(geo.diameter > 0.0))
            throw std::runtime_error("DistillationColumn '" + unit + "': a computed"
                " efficiency reads the tray geometry from `hydraulics {}` and"
                " needs its `diameter` (rating mode).");
        if (!thermo.hasTransport() || !thermo.hasDiffusivity())
            throw std::runtime_error("DistillationColumn '" + unit + "': the AIChE"
                " gas-phase transfer units need the vapour Schmidt number --"
                " declare `transport { vapour { viscosity { model Chung; }"
                " diffusivity { model Fuller; } } }` in the thermo package.");
        if (n == 2)
        {
            if (ed->found("lightKey")) lk = thermo.indexOf(ed->lookupWord("lightKey"));
        }
        else
        {
            //  C734 S4 (design 3.2): n > 2 reads one E_MV per tray on the PSEUDO-BINARY of two
            //  declared keys (Klemola & Ilme 1996 p. 4580): `efficiency { lightKey; heavyKey; }`,
            //  else the operation's own pair; a contradiction between the two is refused.
            pseudo = true;
            auto keyOf = [&](const char* kw, bool& fromEff) -> long
            {
                const bool inE = ed->found(kw), inO = operDict->found(kw);
                fromEff = inE;
                if (!inE && !inO) return -1;
                auto idx = [&](const DictPtr& d, const char* where) -> std::size_t
                {
                    const std::string nm = d->lookupWord(kw);
                    try { return thermo.indexOf(nm); }
                    catch (const std::exception&)
                    {
                        throw std::runtime_error("DistillationColumn '" + unit + "': " + where + "`" + kw + " " + nm
                            + ";` names a component that is not in the column's package -- the pseudo-binary of a"
                              " computed tray efficiency takes two components the column carries.");
                    }
                };
                const std::size_t ie = inE ? idx(ed, "`efficiency { ... }`: ") : 0;
                const std::size_t io = inO ? idx(operDict, "operation: ") : 0;
                if (inE && inO && ie != io)
                    throw std::runtime_error("DistillationColumn '" + unit + "': `efficiency { " + kw
                        + " " + thermo.comp(ie).name() + "; }` contradicts the operation's `" + kw + " "
                        + thermo.comp(io).name() + ";` -- the efficiency's pseudo-binary and the column's"
                        " key pair must be the same pair; drop one of the two.");
                return static_cast<long>(inE ? ie : io);
            };
            bool fe1 = false, fe2 = false;
            const long l = keyOf("lightKey", fe1), h = keyOf("heavyKey", fe2);
            if (l < 0 || h < 0)
                throw std::runtime_error("DistillationColumn '" + unit + "': a computed tray efficiency on "
                    + std::to_string(n) + " components needs the two keys of its pseudo-binary (Klemola &"
                    " Ilme 1996, p. 4580: one E_MV per tray from Y = y_LK/(y_LK + y_HK)); `" + std::string(l < 0 ? "lightKey" : "heavyKey")
                    + "` is not declared -- write `efficiency { lightKey <name>; heavyKey <name>; }` or the"
                    " operation's `lightKey`/`heavyKey` pair.");
            if (l == h)
                throw std::runtime_error("DistillationColumn '" + unit + "': the efficiency's `lightKey` and"
                    " `heavyKey` name the same component.");
            lk = static_cast<std::size_t>(l);
            hk = static_cast<std::size_t>(h);
        }
        columnTypedProperties::requireEffectiveLiquidDiffusivity(thermo, "DistillationColumn '" + unit + "': ");
        if (!thermo.hasLiquidViscosity())
            throw std::runtime_error("DistillationColumn '" + unit + "': the liquid"
                " film needs a liquid viscosity, and the package has none -- declare"
                " `transport { liquid { viscosity { } } }`, or a measured mixture value"
                " (`viscosity { measured { <name> { use method; reason \"...\"; } } }`).");
        const std::string ent = ed->lookupWordOrDefault("entrainment", "FairMedian");
        if (ent != "FairMedian" && ent != "none")
            throw std::runtime_error("DistillationColumn '" + unit + "': "
                + registryRefusal::message("entrainment correction", ent,
                    {"FairMedian", "none"}, "Accepted"));
        entrainment = (ent == "FairMedian");
        if (geo.valve)
        {
            //  C734 S5 / C737 S2b: a valve tray is read by the AIChE efficiency alone, without the
            //  entrainment correction: Perry's Eq. 14-99 (the Fair-median Phi) "has been tested with
            //  sieve trays" (p. 14-41), and the other models read the sieve hole area or weir load.
            //  A two-pass SIEVE tray: every model is legal, the weir load and flood approach per pass.
            const std::string what = geo.passes > 1 ? "a valve, two-pass tray" : "a valve tray";
            if (effModel != TrayEfficiency::Model::AIChE)
                throw std::runtime_error("DistillationColumn '" + unit + "': " + what + " is read by `model AIChE;`"
                    " only (Treybal 3rd ed. p. 182; Perry 9th ed. p. 14-27); `model " + model + ";` reads the sieve"
                    " tray's hole area, weir load or flood approach and has no valve or two-pass form.");
            if (entrainment)
                throw std::runtime_error("DistillationColumn '" + unit + "': " + what + " needs `entrainment none;`"
                    " in `efficiency { }` -- the Fair-median entrainment correction (Perry Eq. 14-99) has been"
                    " tested with sieve trays only (Perry 9th ed. p. 14-41); this valve tray's flood approach"
                    " is rated, but no valve test of the correction exists.");
        }
        //  C737 S1: the areas come from the ONE layout (TrayHydraulics::layout), not a second
        //  expression.  Single pass: the weir is l_w and the flow width the mean of D and l_w.
        //  Two pass: z (and l_w) = the mean of the side and centre weirs; Z per pass; A_a the
        //  whole tray's (review S2-6).
        const TrayHydraulics::Layout lay = TrayHydraulics::layout(geo, geo.diameter);
        tg.activeArea = lay.Aa;
        tg.weirHeight = geo.weirHeight;
        tg.flowPath   = TrayEfficiency::flowPathLength(geo.diameter, lay.lw);
        tg.flowWidth  = 0.5 * (geo.diameter + lay.lw);
        tg.towerArea  = lay.At;                  // == A_T (the callers form it by the same expression)
        static_cast<void>(A_T);
        tg.weirLength = lay.lw;
        tg.holeDiameter = geo.holeDiameter;
        tg.holeAreaFrac = geo.holeAreaFrac;
        if (geo.passes > 1)
        {
            tg.flowPath   = geo.flowPathPerPass;
            tg.flowWidth  = lay.lw;
        }
        {
            std::ostringstream o;
            if (geo.valve)
                o << "  Valve tray: AIChE applied as a first approximation (Treybal 3rd ed. p. 182; Perry 9th ed."
                     " p. 14-27), without the entrainment correction (Perry Eq. 14-99 was tested with sieve trays"
                     " only, p. 14-41).  The hydraulic rating (Klein) is the hydraulics block's.\n";
            if (geo.passes > 1)
            {
                o << "  Two liquid passes: each carries q/" << geo.passes << "; Z = " << std::setprecision(4)
                  << tg.flowPath << " m per pass, flow width z = mean(side " << geo.sideWeirLength << ", centre "
                  << geo.centreWeirLength << ") = " << tg.flowWidth << " m, active area (whole tray) "
                  << tg.activeArea << " m2.\n";
            }
            spec_note = o.str();
        }
        if (effModel == TrayEfficiency::Model::SyedaChuang)
            tg.holePitch = ed->lookupScalar("holePitch", Dims::length);
    }

    Spec spec;
    spec.computed = computedE;
    spec.Edecl = Edecl;
    spec.lk = lk;
    spec.hk = (n == 2) ? 1 - lk : hk;
    spec.pseudoBinary = pseudo;
    spec.entrainment = entrainment;
    spec.passes = geo.passes;
    spec.note = spec_note;
    spec.tg = tg;
    spec.model = effModel;
    spec.modelName = effModelName;
    return spec;
}

TrayEfficiency::Result evaluateTray(const Spec& spec, const ThermoPackage& thermo,
        scalar P, scalar Tj, const sVector& xj, const sVector& yj, scalar Vj,
        scalar Lj, scalar Phi, const BubbleFn& bubble,
        const EquilibriumFn& equilibriumVapour, scalar& sigma)
{
    const std::size_t n = thermo.n();
    const std::size_t lk = spec.lk;
    auto vapourMW = [&](const sVector& yv)
    {
        scalar m = 0.0;
        for (std::size_t i = 0; i < n; ++i) m += yv[i] * thermo.comp(i).MW();
        return m;
    };
    const scalar rhoV = thermo.density(Tj, P, yj, DensityPhase::Vapour);
    const scalar rhoL = TrayHydraulics::liquidDensity(thermo, Tj, P, xj).rho;
    scalar MWL = 0.0;
    for (std::size_t i = 0; i < n; ++i) MWL += xj[i] * thermo.comp(i).MW();
    const scalar muV = thermo.viscosityGas(Tj, yj);
    const std::size_t hk = spec.hk;
    //  C734 S4: n = 2 keeps the literal binary path (pair (0,1), x[j], y*[lk]: the bits of every
    //  binary case); n > 2 evaluates the PSEUDO-BINARY of the two keys (design 3.2).
    const scalar DV  = spec.pseudoBinary ? thermo.diffusivityGas(Tj, P, lk, hk)
                                         : thermo.diffusivityGas(Tj, P, 0, 1);
    const scalar muL = liquidProperty::evaluate(thermo, liquidProperty::Property::viscosity, Tj, P, xj).value;
    //  The liquid diffusivity the property dictionary DECLARES (C398 slice
    //  (d)): the effective value of the binary by the case's composition
    //  rule, the thermodynamic factor taken as 1.  Pseudo-binary: the liquid is the two keys
    //  alone (normalised), so the package's rule sees a binary (it counts the PRESENT components).
    sVector xKeys(n, 0.0);
    scalar Xk = xj[lk];
    scalar Sk = 1.0;
    if (spec.pseudoBinary)
    {
        Sk = xj[lk] + xj[hk];
        Xk = xj[lk] / Sk;
        xKeys[lk] = Xk; xKeys[hk] = 1.0 - Xk;
    }
    const scalar DL  = liquidProperty::evaluate(thermo, liquidProperty::Property::diffusivity, Tj, P,
                                                spec.pseudoBinary ? xKeys : xj).value;
    //  The local slope of the equilibrium line for the light key.  Pseudo-binary: dY*/dX with
    //  Y = y_lk/(y_lk + y_hk), X = x_lk/(x_lk + x_hk) at the tray's own non-key liquid held fixed
    //  (x_lk = X S, x_hk = (1 - X) S, S = x_lk + x_hk): LOCAL, not Klemola's chord (design 3.2).
    const scalar xl = spec.pseudoBinary ? Xk : xj[lk];
    const scalar h  = std::min({1.0e-4, 0.5 * xl, 0.5 * (1.0 - xl)});
    auto ystarAt = [&](scalar xv)
    {
        sVector xp(n, 0.0);
        if (spec.pseudoBinary)
        {
            xp = xj;
            xp[lk] = xv * Sk; xp[hk] = (1.0 - xv) * Sk;
            const scalar Tb = bubble(xp, Tj);
            const sVector ys = equilibriumVapour(xp, Tb);
            return ys[lk] / (ys[lk] + ys[hk]);
        }
        xp[lk] = xv; xp[1 - lk] = 1.0 - xv;
        const scalar Tb = bubble(xp, Tj);
        return equilibriumVapour(xp, Tb)[lk];
    };
    const scalar m = (h > 0.0) ? (ystarAt(xl + h) - ystarAt(xl - h)) / (2.0 * h) : 1.0;
    TrayEfficiency::State st;
    st.vapourVolFlow = Vj * vapourMW(yj) / rhoV;
    st.liquidVolFlow = Lj * MWL / rhoL / spec.passes;   // C734 S5: each pass carries q/passes
    st.rhoV   = rhoV;
    st.rhoL   = rhoL;
    st.ScV    = muV / (rhoV * DV);
    st.DV     = DV;
    st.DL     = DL;
    st.muL    = muL;
    st.sigma  = TrayHydraulics::surfaceTension(thermo, Tj, P, xj).rho;   // the package's, exactly as the hydraulics take it (C398 A4)
    sigma = st.sigma;
    //  (no `sigma` typed in `hydraulics {}` since C398 A4: one surface tension per tray)
    st.m      = m;
    st.lambda = m * Vj / Lj;
    //  Molar densities: c_G = rho_V/M_V, c_L = rho_L/M_L.
    st.cGoverCL = (rhoV / vapourMW(yj)) / (rhoL / MWL);
    st.GoverL   = (Vj * vapourMW(yj)) / (Lj * MWL);
    st.floodApproach = Phi;
    st.entrainment   = spec.entrainment;
    TrayEfficiency::Result res = TrayEfficiency::evaluate(spec.model, spec.tg, st);
    res.m = m;
    return res;
}

std::vector<scalar> floodApproach(const Spec& spec, const ThermoPackage& thermo,
        scalar P, const std::vector<scalar>& T, const std::vector<sVector>& x,
        const std::vector<sVector>& y, const std::vector<scalar>& V,
        const std::vector<scalar>& L, const TrayHydraulics::Geometry& geo)
{
    const std::size_t N = T.size();
    std::vector<scalar> Phi(N, -1.0);
    if (spec.needsFloodApproach())
    {
        std::vector<scalar> Vt(V);
        Vt[N-1] = 0.0;
        const auto hr = TrayHydraulics::evaluate(thermo, P, T, x, y, Vt, L, geo, 0);
        for (const auto& s : hr.stages) Phi[s.index - 1] = s.floodApproach;
    }
    return Phi;
}

SettleResult settle(std::size_t N, std::vector<scalar>& E,
        std::vector<TrayEfficiency::Result>& eff, scalar tol, int maxPasses,
        const std::function<std::vector<scalar>()>& phi,
        const std::function<TrayEfficiency::Result(std::size_t, scalar)>& tray,
        const std::function<void()>& inner)
{
    SettleResult r;
    scalar dE = 1.0;
    int passes = 0;
    for (passes = 1; passes <= maxPasses; ++passes)
    {
        const std::vector<scalar> Phi = phi();
        dE = 0.0;
        for (std::size_t j = 0; j + 1 < N; ++j)
        {
            eff[j] = tray(j, Phi[j]);
            dE = std::max(dE, std::abs(eff[j].EMV - E[j]));
            E[j] = eff[j].EMV;
        }
        inner();
        if (dE < tol) break;
    }
    r.passes = passes;
    r.dE = dE;
    r.converged = (dE < tol);
    return r;
}


//  ---- C734 S3: the one tray vapour, the adapter, the contracting loop -----

std::vector<sVector> trayVapour(const std::vector<sVector>& yStar,
        const std::vector<sVector>& x,
        const std::function<void(std::vector<sVector>&)>* map)
{
    std::vector<sVector> y = yStar;
    if (map && *map)
    {
        std::vector<sVector> yM = yStar;
        (*map)(yM);
        for (std::size_t j = 0; j < y.size(); ++j)
            for (std::size_t i = 0; i < y[j].size(); ++i)
                if (x[j][i] > 1.0e-12) y[j][i] = yM[j][i];
    }
    return y;
}

std::vector<sVector> propertyVapour(const std::vector<sVector>& y, NegativeTrace* neg)
{
    std::vector<sVector> yp = y;
    for (std::size_t j = 0; j < yp.size(); ++j)
    {
        bool any = false;
        scalar s = 0.0;
        for (std::size_t i = 0; i < yp[j].size(); ++i)
        {
            if (yp[j][i] < 0.0)
            {
                if (neg && yp[j][i] < neg->worst)
                { neg->worst = yp[j][i]; neg->comp = i; neg->stage = j; }
                yp[j][i] = 0.0;
                any = true;
            }
            s += yp[j][i];
        }
        if (s > 0.0) for (auto& v : yp[j]) v /= s;
        if (any && neg) ++neg->stages;
    }
    return yp;
}

ProfilePass evaluateProfile(const Spec& spec, const ThermoPackage& thermo, scalar P,
        const std::vector<scalar>& T, const std::vector<sVector>& x,
        const std::vector<scalar>& V, const std::vector<scalar>& L,
        const std::vector<sVector>& yRows, std::size_t jTop,
        const TrayHydraulics::Geometry& geo,
        const BubbleFn& bubble, const EquilibriumFn& equilibriumVapour)
{
    const std::size_t N = T.size();
    ProfilePass pp;
    pp.eff.assign(N, TrayEfficiency::Result{});
    pp.sigma.assign(N, 0.0);
    const std::vector<sVector> yp = propertyVapour(yRows, &pp.neg);
    //  the flood approach on the same vapour (a partial condenser has V = 0 and drops out)
    pp.Phi = floodApproach(spec, thermo, P, T, x, yp, V, L, geo);
    for (std::size_t j = jTop; j + 1 < N; ++j)
        pp.eff[j] = evaluateTray(spec, thermo, P, T[j], x[j], yp[j], V[j], L[j],
                                 pp.Phi[j], bubble, equilibriumVapour, pp.sigma[j]);
    return pp;
}

SettleResult settle(std::size_t N, std::vector<scalar>& E,
        std::vector<TrayEfficiency::Result>& eff, scalar tol, int maxPasses,
        const std::function<std::vector<scalar>()>& phi,
        const std::function<TrayEfficiency::Result(std::size_t, scalar)>& tray,
        const SettlePolicy& pol)
{
    SettleResult r;
    const std::size_t j0 = pol.jTop;
    solver::Wegstein weg(N, pol.qMin, pol.qMax);
    bool relaxed = false;
    int rhoAbove = 0, rhoDiverging = 0;
    std::vector<int> signPrev(N, 0), flips(N, 0);
    scalar dEprev = -1.0;
    auto fmt = [](scalar v) { std::ostringstream o; o << std::scientific << std::setprecision(3) << v; return o.str(); };
    std::vector<scalar> G(N, 1.0);
    for (int k = 1; ; ++k)
    {
        //  G^k = f(u^k): the kernel on the profile solved at E^k
        std::vector<TrayEfficiency::Result> effK(eff);
        try
        {
            const std::vector<scalar> Phi = phi();
            for (std::size_t j = j0; j + 1 < N; ++j) effK[j] = tray(j, Phi[j]);
        }
        catch (const std::exception& ex)
        {
            throw std::runtime_error(std::string("on efficiency pass ") + std::to_string(k)
                + ", before the efficiencies settled -- this is the efficiency of a column"
                  " solved at the pass's E (E = 1 on pass 1), not the column's answer: " + ex.what());
        }
        eff = effK;
        PassRecord rec;
        rec.pass = k;
        rec.dE = 0.0;
        for (std::size_t j = 0; j < N; ++j) G[j] = E[j];
        for (std::size_t j = j0; j + 1 < N; ++j)
        {
            G[j] = effK[j].EMV;
            const scalar d = G[j] - E[j];
            if (std::abs(d) > rec.dE) { rec.dE = std::abs(d); rec.jStar = j; }
            const int sg = (d > 0.0) - (d < 0.0);
            flips[j] = (sg != 0 && signPrev[j] != 0 && sg != signPrev[j]) ? flips[j] + 1 : 0;
            signPrev[j] = sg;
        }
        rec.ratio = (dEprev > 0.0) ? rec.dE / dEprev : -1.0;
        r.history.push_back(rec);
        r.passes = k;
        r.dE = rec.dE;
        r.ratio = rec.ratio;
        const scalar dE = rec.dE, rho = rec.ratio;
        //  THE STOP (design 2.2): the a-posteriori bound of a contraction once two ratios
        //  exist; plain dE on a fast contraction; dE_1 below 1e-10 on pass 1.
        const bool stop = (k >= 3 && rho >= 0.0 && rho < 1.0 && dE * rho / (1.0 - rho) < tol)
                       || (k >= 2 && rho >= 0.0 && rho < 0.1 && dE < tol)
                       || (k == 1 && dE < 1.0e-10);
        if (stop)
        {
            if (pol.onPass) pol.onPass(rec);
            r.converged = true;
            if (k == 1) return r;                    // dE_1 < 1e-10: E^1 already is the fixed point
            //  THE FINAL PASS: the bound says G^k is within tol of the fixed point, so the column
            //  is re-solved once at E = G^k and the kernel evaluated on that profile; the residual
            //  max_j |f(u)_j - E_j| published is this pass's (E4: < tol).
            if (!pol.innerAt(G))
                throw std::runtime_error("the column did not converge at the settled efficiencies"
                    " (final pass " + std::to_string(k + 1) + ", the bound had been met at "
                    + fmt(dE * rho / (1.0 - rho)) + ") -- the efficiencies are not published.");
            E = G;
            std::vector<TrayEfficiency::Result> effF(eff);
            const std::vector<scalar> PhiF = phi();
            PassRecord fin;
            fin.pass = k + 1;
            for (std::size_t j = j0; j + 1 < N; ++j)
            {
                effF[j] = tray(j, PhiF[j]);
                const scalar d = std::abs(effF[j].EMV - E[j]);
                if (d > fin.dE) { fin.dE = d; fin.jStar = j; }
            }
            fin.ratio = (dE > 0.0) ? fin.dE / dE : -1.0;
            eff = effF;
            r.history.push_back(fin);
            r.passes = k + 1;
            r.dE = fin.dE;
            r.ratio = fin.ratio;
            if (pol.onPass) pol.onPass(fin);
            return r;
        }
        //  EARLY REFUSAL: rho >= 1 on three consecutive passes after relaxation engaged.
        rhoDiverging = (relaxed && rho >= 1.0) ? rhoDiverging + 1 : 0;
        if (rhoDiverging >= 3 || k >= maxPasses)
        {
            if (pol.onPass) pol.onPass(rec);
            throw std::runtime_error(std::string("the computed tray efficiencies did not settle: ")
                + (rhoDiverging >= 3 ? "the loop DIVERGES (contraction ratio >= 1 on three"
                                       " consecutive passes after the relaxation engaged)"
                                     : "pass cap of " + std::to_string(maxPasses) + " reached")
                + " on pass " + std::to_string(k) + ", last change " + fmt(dE) + " on "
                + (pol.describeTray ? pol.describeTray(rec.jStar) : "stage " + std::to_string(rec.jStar + 1))
                + ", last ratio " + fmt(rho) + ".");
        }
        //  THE MEASURED TRIGGER of the relaxation: rho > 0.5 on two consecutive passes,
        //  or the worst tray's change alternating in sign twice running on a pass with rho > 0.5.
        rhoAbove = (rho > 0.5) ? rhoAbove + 1 : 0;
        const bool alternating = flips[rec.jStar] >= 2 && rho > 0.5;
        const sVector xw(E.begin(), E.end()), gw(G.begin(), G.end());
        const sVector wNext = weg.step(xw, gw);       // the secant history runs from pass 1
        if (!relaxed && (rhoAbove >= 2 || alternating))
        {
            relaxed = true;
            r.relaxedFrom = k;
        }
        std::vector<scalar> En(G);
        if (relaxed)
        {
            rec.relaxed = true;
            const auto& q = weg.lastQ();
            const auto& st = weg.lastStatus();
            bool first = (r.qLo == 0.0 && r.qHi == 0.0);
            for (std::size_t j = j0; j + 1 < N; ++j)
            {
                En[j] = wNext[j];
                if (j < st.size() && st[j] != 0)
                {
                    if (first) { r.qLo = r.qHi = q[j]; first = false; }
                    r.qLo = std::min(r.qLo, q[j]);  r.qHi = std::max(r.qHi, q[j]);
                    if (st[j] == 2) ++r.clampsMin;
                    if (st[j] == 3) ++r.clampsMax;
                }
            }
        }
        if (!pol.innerAt(En))
        {
            std::vector<scalar> Eh(E);
            for (std::size_t j = 0; j < N; ++j) Eh[j] = E[j] + 0.5 * (En[j] - E[j]);
            rec.halfStep = true;
            ++r.halfSteps;
            if (!pol.innerAt(Eh))
            {
                if (pol.onPass) pol.onPass(rec);
                throw std::runtime_error("the column did not converge on efficiency pass "
                    + std::to_string(k + 1) + ", nor at the half step back toward the E it"
                    " was last solved at -- this is not a verdict on the column at its"
                    " computed efficiencies, which were not reached (last change " + fmt(dE)
                    + " on " + (pol.describeTray ? pol.describeTray(rec.jStar)
                                                 : "stage " + std::to_string(rec.jStar + 1)) + ").");
            }
            En = Eh;
        }
        r.history.back() = rec;
        if (pol.onPass) pol.onPass(rec);
        E = En;
        dEprev = dE;
    }
}

}   // namespace columnTrayEfficiency
}   // namespace Choupo
