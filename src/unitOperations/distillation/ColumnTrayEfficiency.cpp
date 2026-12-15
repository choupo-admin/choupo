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
#include <stdexcept>

namespace Choupo
{
namespace columnTrayEfficiency
{

Spec readSpec(const DictPtr& operDict, const ThermoPackage& thermo,
              const std::string& unit, std::size_t n, bool hasHyd,
              const TrayHydraulics::Geometry& geo, scalar A_T)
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

    std::size_t lk = 0;
    bool entrainment = false;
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
        if (n != 2)
            throw std::runtime_error("DistillationColumn '" + unit + "': the "
                + model + " tray efficiency is implemented for a BINARY (one key"
                " pair, one liquid and one gas diffusivity); this package has "
                + std::to_string(n) + " components.");
        if (!hasHyd || !(geo.diameter > 0.0))
            throw std::runtime_error("DistillationColumn '" + unit + "': a computed"
                " efficiency reads the tray geometry from `hydraulics {}` and"
                " needs its `diameter` (rating mode).");
        if (!thermo.hasTransport() || !thermo.hasDiffusivity())
            throw std::runtime_error("DistillationColumn '" + unit + "': the AIChE"
                " gas-phase transfer units need the vapour Schmidt number --"
                " declare `transport { vapour { viscosity { model Chung; }"
                " diffusivity { model Fuller; } } }` in the thermo package.");
        if (ed->found("lightKey")) lk = thermo.indexOf(ed->lookupWord("lightKey"));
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
        const scalar lw = geo.weirLengthFrac * geo.diameter;
        tg.activeArea = A_T * (1.0 - 2.0 * geo.downcomerFrac);
        tg.weirHeight = geo.weirHeight;
        tg.flowPath   = TrayEfficiency::flowPathLength(geo.diameter, lw);
        tg.flowWidth  = 0.5 * (geo.diameter + lw);
        tg.towerArea  = A_T;
        tg.weirLength = lw;
        tg.holeDiameter = geo.holeDiameter;
        tg.holeAreaFrac = geo.holeAreaFrac;
        if (effModel == TrayEfficiency::Model::SyedaChuang)
            tg.holePitch = ed->lookupScalar("holePitch", Dims::length);
    }

    Spec spec;
    spec.computed = computedE;
    spec.Edecl = Edecl;
    spec.lk = lk;
    spec.entrainment = entrainment;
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
    const scalar DV  = thermo.diffusivityGas(Tj, P, 0, 1);
    const scalar muL = liquidProperty::evaluate(thermo, liquidProperty::Property::viscosity, Tj, P, xj).value;
    //  The liquid diffusivity the property dictionary DECLARES (C398 slice
    //  (d)): the effective value of the binary by the case's composition
    //  rule, the thermodynamic factor taken as 1.
    const scalar DL  = liquidProperty::evaluate(thermo, liquidProperty::Property::diffusivity, Tj, P, xj).value;
    //  The local slope of the equilibrium line for the light key.
    const scalar xl = xj[lk];
    const scalar h  = std::min({1.0e-4, 0.5 * xl, 0.5 * (1.0 - xl)});
    auto ystarAt = [&](scalar xv)
    {
        sVector xp(n, 0.0);
        xp[lk] = xv; xp[1 - lk] = 1.0 - xv;
        const scalar Tb = bubble(xp, Tj);
        return equilibriumVapour(xp, Tb)[lk];
    };
    const scalar m = (h > 0.0) ? (ystarAt(xl + h) - ystarAt(xl - h)) / (2.0 * h) : 1.0;
    TrayEfficiency::State st;
    st.vapourVolFlow = Vj * vapourMW(yj) / rhoV;
    st.liquidVolFlow = Lj * MWL / rhoL;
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
    return TrayEfficiency::evaluate(spec.model, spec.tg, st);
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

}   // namespace columnTrayEfficiency
}   // namespace Choupo
