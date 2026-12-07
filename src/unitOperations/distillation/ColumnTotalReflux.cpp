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

//  C566 S3: moved VERBATIM out of DistillationColumn.cpp.

#include "unitOperations/distillation/ColumnInternal.H"
#include <sstream>
#include <stdexcept>
#include <iomanip>

namespace Choupo
{
using namespace columnInternal;

// ===========================================================================
//   TOTAL REFLUX (`model totalReflux;`, DEV.md 4c C329 first delivery).
//
//   THE PHYSICAL MODE.  No feed, no products: the condenser returns every
//   mole the top tray sends up, the reboiler boils every mole the bottom tray
//   sends down.  This is how efficiency is measured on a test column (FRI,
//   Yanagi & Sakata 1982; Schulz et al. 2018), because the result then
//   depends on the trays and on nothing else.
//
//   WHAT TOTAL REFLUX MAKES EXACT, WITHOUT ANY CMO ASSUMPTION.  Cut the column
//   between tray j and the stage below it.  Nothing leaves the column, so the
//   component flows crossing the cut balance one by one:
//
//       V_{j+1} y_{j+1,i} = L_j x_{j,i}     for every i
//
//   Summing over i gives V_{j+1} = L_j, and then y_{j+1} = x_j: the operating
//   line IS the diagonal y = x.  The energy crossing the same cut is the one
//   heat the column receives, so on every cut
//
//       V_{j+1} h_V(y_{j+1}, T_{j+1}) - L_j h_L(x_j, T_j) = Q_reboiler
//
//   and the vapour flow changes from tray to tray exactly as the latent heat
//   does.  Every stage energy balance is therefore solved, not assumed.
//
//   THE DEGREES OF FREEDOM.  Per stage the unknowns are x (c), y (c), T, L
//   and V (2c + 3) and the equations are the c component balances, the c
//   equilibrium/Murphree relations, two summations and the energy balance
//   (2c + 3).  Over the whole column, with no stream crossing its boundary,
//   the c component balances SUMMED over the stages read 0 = 0: c of them
//   are dependent.  The column also carries two duties and one energy
//   balance over the whole (Q_R + Q_C = 0).  What is left open is c numbers:
//   how much of each component circulates.  A real test column fixes them
//   by its CHARGE and the liquid it holds up on each tray -- a steady stage
//   model has no hold-up, so it cannot.  They are closed here by
//       (1) the boil-up (one number: the vapour leaving the reboiler, as a
//           molar rate or as an F-factor on the tower area), and
//       (2) the liquid composition at one point (c - 1 numbers): the
//           reboiler liquid, which is what a test report gives (Yanagi &
//           Sakata 1982, Table III, "reboiler liquid").
//   With those, the column is solved by MARCHING up from the reboiler, one
//   bubble point per stage, with no iteration across stages.
//
//   When the efficiency is COMPUTED (`efficiency { model AIChE; }`) it
//   depends on the traffic and the traffic on the compositions, so the
//   march is repeated on the efficiencies of the previous march until they
//   stop moving (announced, with the count).
//
//   NOT MODELLED, said in the output: the tray pressure drop is not fed back
//   (every stage at the declared P; the hydraulics pass reports the drop);
//   the composition can be fixed only at the reboiler.
// ===========================================================================
int DistillationColumn::solveTotalReflux(const DictPtr& dict,
                                         const ThermoPackage& thermo,
                                         int verbosity)
{
    auto operDict = dict->subDict("operation");
    if (operDict->found("packing"))
    {
        if (operDict->found("efficiency"))
            throw std::runtime_error("DistillationColumn '" + dict->name() + "': `packing {}`"
                " (a packed bed) and `efficiency {}` (a tray efficiency) are two"
                " different columns; the packed route does not read `efficiency`."
                "  Declare one of them.");
        return solveTotalRefluxPacked(dict, thermo, verbosity);
    }
    const std::string unit = dict->name();
    const std::size_t n = thermo.n();

    //  A column at total reflux has no ports.  Anything that would make one
    //  is refused by name rather than ignored.
    for (const char* k : {"feed", "inputStreams", "reaction"})
        if (dict->found(k))
            throw std::runtime_error("DistillationColumn '" + unit + "': `model"
                " totalReflux;` has no feed and no products -- remove the `in` /"
                " `inputs` wire and any reaction (found `" + std::string(k) + "`).");
    for (const char* k : {"feeds", "sideDraws", "refluxRatio", "distillateRate",
                          "feedStage", "distillateRecovery", "refluxTemperature"})
        if (operDict->found(k))
            throw std::runtime_error("DistillationColumn '" + unit + "': `" + k
                + "` has no meaning at total reflux (no feed, no distillate, no"
                  " bottoms); the specification is `totalReflux { boilupRate |"
                  " fFactor; specifiedAt reboiler; composition {...}; }`.");

    const int Nint = static_cast<int>(operDict->lookupScalar("nStages"));
    if (Nint < 3)
        throw std::runtime_error("DistillationColumn '" + unit + "': total reflux"
            " needs at least two trays above the reboiler (nStages >= 3).");
    const std::size_t N = static_cast<std::size_t>(Nint);
    const scalar P = operDict->lookupScalar("P", Dims::pressure);
    if (readCondenserType(operDict, unit, verbosity) != CondenserType::total)
        throw std::runtime_error("DistillationColumn '" + unit + "': total reflux"
            " is modelled with a TOTAL condenser (every mole of overhead vapour"
            " returns as reflux).");

    auto tr = operDict->subDict("totalReflux");
    const std::string at = tr->lookupWordOrDefault("specifiedAt", "reboiler");
    if (at != "reboiler")
        throw std::runtime_error("DistillationColumn '" + unit + "': "
            + registryRefusal::message("total-reflux composition location", at,
                {"reboiler"}, "Accepted"));
    sVector xN(n, 0.0);
    {
        auto comp = tr->subDict("composition");
        scalar s = 0.0;
        for (const auto& key : comp->keys())
        {
            const std::size_t i = thermo.indexOf(key);
            xN[i] = comp->lookupScalar(key);
            if (xN[i] < 0.0)
                throw std::runtime_error("DistillationColumn '" + unit
                    + "': a negative mole fraction in totalReflux.composition");
            s += xN[i];
        }
        if (!(s > 0.0))
            throw std::runtime_error("DistillationColumn '" + unit
                + "': totalReflux.composition is empty");
        for (auto& v : xN) v /= s;
    }
    const bool hasRate = tr->found("boilupRate");
    const bool hasF    = tr->found("fFactor");
    if (hasRate == hasF)
        throw std::runtime_error("DistillationColumn '" + unit + "': give exactly"
            " ONE of `boilupRate` (the vapour leaving the reboiler, a molar flow)"
            " or `fFactor` (that vapour's F-factor on the TOWER cross-section,"
            " (m/s)(kg/m3)^0.5, which needs `hydraulics { diameter ...; }`).");

    //  Tray geometry, one home: the hydraulics block.
    const bool hasHyd = operDict->found("hydraulics");
    TrayHydraulics::Geometry geo;
    if (hasHyd) geo = TrayHydraulics::readGeometry(operDict->subDict("hydraulics"));
    const scalar A_T = (geo.diameter > 0.0)
                     ? 0.25 * constant::pi * geo.diameter * geo.diameter : 0.0;
    if (hasF && !(A_T > 0.0))
        throw std::runtime_error("DistillationColumn '" + unit + "': `fFactor`"
            " is a velocity on the tower area, so it needs a declared"
            " `hydraulics { diameter ...; }` (rating mode).");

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

    const ColumnEnthalpy hs = columnEnthalpySurface(thermo, P, {{350.0, xN}});

    //  ---- One march up the column on a given efficiency profile -------
    std::vector<scalar>  T(N, 0.0), V(N, 0.0), L(N, 0.0), E(N, computedE ? 1.0 : Edecl);
    std::vector<sVector> x(N, sVector(n, 0.0)), y(N, sVector(n, 0.0)), ys(N, sVector(n, 0.0));
    sVector xD(n, 0.0);
    scalar TD = 0.0, QR = 0.0, QC = 0.0, Lreflux = 0.0;
    E[N-1] = 1.0;                                   // the reboiler is an equilibrium stage
    bool bubbleOk = true, clipped = false;

    auto bubble = [&](const sVector& xl, scalar Tg)
    {
        bool ok = true;
        const scalar Tb = bubbleTWithItsVapour(thermo, xl, P, Tg, 1.0e-12, &ok);
        bubbleOk = bubbleOk && ok;
        return Tb;
    };
    auto equilibriumVapour = [&](const sVector& xl, scalar Tl)
    {
        return normalisedVapour(stageVapourK(thermo, Tl, P, xl), xl);
    };
    auto vapourMW = [&](const sVector& yv)
    {
        scalar m = 0.0;
        for (std::size_t i = 0; i < n; ++i) m += yv[i] * thermo.comp(i).MW();
        return m;
    };

    auto march = [&]()
    {
        bubbleOk = true; clipped = false;
        x[N-1] = xN;
        T[N-1] = bubble(xN, 350.0);
        ys[N-1] = equilibriumVapour(xN, T[N-1]);
        y[N-1]  = ys[N-1];
        if (hasRate)
            V[N-1] = tr->lookupScalar("boilupRate", Dims::molarFlow);
        else
        {
            const scalar rhoV = thermo.density(T[N-1], P, y[N-1], DensityPhase::Vapour);
            //  F = u sqrt(rho_V),  u = m_V/(rho_V A_T)  =>  m_V = F A_T sqrt(rho_V)
            V[N-1] = tr->lookupScalar("fFactor") * A_T * std::sqrt(rhoV) / vapourMW(y[N-1]);
        }
        if (!(V[N-1] > 0.0))
            throw std::runtime_error("DistillationColumn '" + unit
                + "': the boil-up must be positive");
        L[N-1] = 0.0;                               // no bottoms product
        //  The liquid falling into the reboiler: y = x on the cut.
        x[N-2] = y[N-1];
        T[N-2] = bubble(x[N-2], T[N-1]);
        L[N-2] = V[N-1];
        QR = V[N-1] * (hs.hV(y[N-1], T[N-1]) - hs.hL(x[N-2], T[N-2]));
        for (std::size_t jj = N - 1; jj-- > 0; )
        {
            const std::size_t j = jj;
            ys[j] = equilibriumVapour(x[j], T[j]);
            scalar s = 0.0;
            for (std::size_t i = 0; i < n; ++i)
            {
                y[j][i] = y[j+1][i] + E[j] * (ys[j][i] - y[j+1][i]);
                if (y[j][i] < 0.0) { y[j][i] = 0.0; clipped = true; }
                s += y[j][i];
            }
            for (auto& v : y[j]) v /= s;
            //  The liquid on the cut above this tray carries y_j, at its own
            //  bubble point (for j = 0 that liquid is the saturated reflux).
            const sVector xa = y[j];
            const scalar  Ta = bubble(xa, T[j]);
            V[j] = QR / (hs.hV(y[j], T[j]) - hs.hL(xa, Ta));
            if (j > 0) { x[j-1] = xa; T[j-1] = Ta; L[j-1] = V[j]; }
            else       { xD = xa; TD = Ta; Lreflux = V[0]; }
        }
        QC = Lreflux * hs.hL(xD, TD) - V[0] * hs.hV(y[0], T[0]);
    };

    //  ---- The computed efficiency of one tray on the current march -----
    std::vector<TrayEfficiency::Result> eff(N);
    std::vector<scalar> sigmaEff(N, 0.0);      // the surface tension each tray's efficiency took (C398 A4)
    auto trayEfficiency = [&](std::size_t j, scalar Phi)
    {
        const scalar rhoV = thermo.density(T[j], P, y[j], DensityPhase::Vapour);
        const scalar rhoL = TrayHydraulics::liquidDensity(thermo, T[j], P, x[j]).rho;
        scalar MWL = 0.0;
        for (std::size_t i = 0; i < n; ++i) MWL += x[j][i] * thermo.comp(i).MW();
        const scalar muV = thermo.viscosityGas(T[j], y[j]);
        const scalar DV  = thermo.diffusivityGas(T[j], P, 0, 1);
        const scalar muL = liquidProperty::evaluate(thermo, liquidProperty::Property::viscosity, T[j], P, x[j]).value;
        //  The liquid diffusivity the property dictionary DECLARES (C398 slice
        //  (d)): the effective value of the binary by the case's composition
        //  rule, the thermodynamic factor taken as 1.
        const scalar DL  = liquidProperty::evaluate(thermo, liquidProperty::Property::diffusivity, T[j], P, x[j]).value;
        //  The local slope of the equilibrium line for the light key.
        const scalar xl = x[j][lk];
        const scalar h  = std::min({1.0e-4, 0.5 * xl, 0.5 * (1.0 - xl)});
        auto ystarAt = [&](scalar xv)
        {
            sVector xp(n, 0.0);
            xp[lk] = xv; xp[1 - lk] = 1.0 - xv;
            const scalar Tb = bubble(xp, T[j]);
            return equilibriumVapour(xp, Tb)[lk];
        };
        const scalar m = (h > 0.0) ? (ystarAt(xl + h) - ystarAt(xl - h)) / (2.0 * h) : 1.0;
        TrayEfficiency::State st;
        st.vapourVolFlow = V[j] * vapourMW(y[j]) / rhoV;
        st.liquidVolFlow = L[j] * MWL / rhoL;
        st.rhoV   = rhoV;
        st.rhoL   = rhoL;
        st.ScV    = muV / (rhoV * DV);
        st.DV     = DV;
        st.DL     = DL;
        st.muL    = muL;
        st.sigma  = TrayHydraulics::surfaceTension(thermo, T[j], P, x[j]).rho;   // the package's, exactly as the hydraulics take it (C398 A4)
        sigmaEff[j] = st.sigma;
        //  (no `sigma` typed in `hydraulics {}` since C398 A4: one surface tension per tray)
        st.m      = m;
        st.lambda = m * V[j] / L[j];
        //  Molar densities: c_G = rho_V/M_V, c_L = rho_L/M_L.
        st.cGoverCL = (rhoV / vapourMW(y[j])) / (rhoL / MWL);
        st.GoverL   = (V[j] * vapourMW(y[j])) / (L[j] * MWL);
        st.floodApproach = Phi;
        st.entrainment   = entrainment;
        return TrayEfficiency::evaluate(effModel, tg, st);
    };

    int passes = 0;
    march();
    if (computedE)
    {
        scalar dE = 1.0;
        for (passes = 1; passes <= 100; ++passes)
        {
            std::vector<scalar> Phi(N, -1.0);
            if (entrainment || effModel == TrayEfficiency::Model::ChanFair)
            {
                std::vector<scalar> Vt(V);
                Vt[N-1] = 0.0;
                const auto hr = TrayHydraulics::evaluate(thermo, P, T, x, y, Vt, L, geo, 0);
                for (const auto& s : hr.stages) Phi[s.index - 1] = s.floodApproach;
            }
            dE = 0.0;
            for (std::size_t j = 0; j + 1 < N; ++j)
            {
                eff[j] = trayEfficiency(j, Phi[j]);
                dE = std::max(dE, std::abs(eff[j].EMV - E[j]));
                E[j] = eff[j].EMV;
            }
            march();
            if (dE < 1.0e-10) break;
        }
        if (!(dE < 1.0e-10))
            throw std::runtime_error("DistillationColumn '" + unit + "': the"
                " computed tray efficiencies did not settle in 100 marches"
                " (last change " + std::to_string(dE) + ").");
        if (verbosity >= 2)
            std::cout << "  [totalReflux] efficiency from the internals: " << passes
                      << " march(es) until every tray's E_MV moved by < 1e-10.\n";
    }
    if (!bubbleOk)
        std::cout << "  [totalReflux] " << unit << ": WARNING -- a bubble point"
                     " did not meet its tolerance on at least one stage.\n";
    if (clipped)
        std::cout << "  [totalReflux] " << unit << ": a Murphree vapour had a"
                     " negative mole fraction (E_MV > 1 on a trace component);"
                     " it was clipped to zero and the vapour renormalised.\n";

    //  ---- What the test report would compute (Yanagi & Sakata 1982) ----
    //  The overall tray efficiency from the composition profile: the slope of
    //  ln(x/(1-x)) per tray over ln(alpha) (Fenske at total reflux), between
    //  the liquids leaving the bottom tray and the top tray, alpha the
    //  geometric mean of the two trays' equilibrium relative volatilities.
    const std::size_t nTrays = N - 1;
    const std::size_t hk = (n > 1) ? ((lk == 0) ? 1 : 0) : 0;
    scalar Eo = 0.0, alphaMean = 0.0, Nt = 0.0;
    if (n >= 2)
    {
        auto alphaAt = [&](std::size_t j)
        {
            const sVector K = stageVapourK(thermo, T[j], P, x[j]);
            return K[lk] / K[hk];
        };
        alphaMean = std::sqrt(alphaAt(0) * alphaAt(N - 2));
        auto r = [&](const sVector& v) { return v[lk] / v[hk]; };
        Nt = std::log(r(x[0]) / r(x[N-2])) / std::log(alphaMean);
        Eo = Nt / static_cast<scalar>(nTrays - 1);
    }

    //  ---- Report ------------------------------------------------------
    {
    std::ostringstream rep;
    rep << "\n=================  DistillationColumn (total reflux)  =================\n"
              << "  No feed, no products; " << nTrays << " trays + reboiler at "
              << std::fixed << std::setprecision(3) << P * 1.0e-5 << std::defaultfloat << " bar (pressure drop NOT fed back to the stages).\n"
              << "  Specified: reboiler liquid ";
    for (std::size_t i = 0; i < n; ++i)
        rep << thermo.comp(i).name() << "=" << std::setprecision(5) << xN[i] << " ";
    rep << "; boil-up " << std::setprecision(6) << V[N-1] * 3600.0 << " kmol/h"
              << (hasF ? " (from the declared F-factor)" : "") << "\n"
              << "  Efficiency: " << (!computedE ? std::string("declared E_MV")
                    : effModel == TrayEfficiency::Model::AIChE
                        ? std::string("COMPUTED, AIChE (Treybal 3ed Eqs 6.38, 6.51-6.64)")
                    : effModel == TrayEfficiency::Model::ChanFair
                        ? std::string("COMPUTED, Chan & Fair 1984 (Eqs 9-26) + Barker-Self eddy diffusion")
                        : std::string("COMPUTED, Syeda, Afacan & Chuang 2007 (Eqs 1-35) + Garcia-Fair eddy diffusion"))
              << (computedE && entrainment ? " + Colburn/Fair entrainment (Perry 9ed 14-98, 14-99 median)" : "")
              << "\n\n    stage     T [K]   x(" << thermo.comp(lk).name() << ")   y("
              << thermo.comp(lk).name() << ")    V [kmol/h]   E_MV\n";
    for (std::size_t j = 0; j < N; ++j)
        rep << "    " << std::setw(4) << (j + 1) << "  " << std::fixed
                  << std::setprecision(2) << std::setw(9) << T[j] << "  "
                  << std::setprecision(5) << std::setw(8) << x[j][lk] << "  "
                  << std::setw(8) << y[j][lk] << "  " << std::setprecision(3)
                  << std::setw(11) << V[j] * 3600.0 << "   " << std::setprecision(4)
                  << E[j] << ((j + 1 == N) ? "  (reboiler)" : "") << "\n";
    rep << std::defaultfloat << std::setprecision(6)
              << "\n  Reflux (= overhead vapour) " << thermo.comp(lk).name() << " = " << xD[lk]
              << "\n  Q_reboiler = " << QR << " kW   Q_condenser = " << QC << " kW\n"
              << "  Overall tray efficiency (Fenske slope over the trays, alpha = "
              << alphaMean << "): " << Eo << "\n";
    if (computedE && effModel == TrayEfficiency::Model::AIChE)
        rep << "  NOT SEEN by the AIChE correlations: hole area, hole diameter, tray"
                     " spacing; open area acts only through the hydraulics (flood approach"
                     " -> entrainment, pressure drop).  Weeping is not modelled.\n";
    if (computedE && effModel == TrayEfficiency::Model::ChanFair)
        rep << "  Chan & Fair: open area acts only through the approach to flood f;"
                     " fitted (1984, Table I) on a data bank that INCLUDES the FRI trays of"
                     " Yanagi & Sakata.  Weeping is not modelled.\n";
    if (computedE && effModel == TrayEfficiency::Model::SyedaChuang)
        rep << "  Syeda-Afacan-Chuang: sees the hole velocity, the open area and the"
                     " hole pitch; its constant C'' = 0.16 was FITTED to FRI data that include"
                     " Yanagi & Sakata (in-sample).  Eq 28 read WITH t_GLB, Eq 33 with h_w^0.5"
                     " (see TrayEfficiency.H).  Weeping is not modelled.\n";
    rep << "=======================================================================\n\n";
    std::cout << rep.str();
    }

    //  ---- KPIs, profile, closures --------------------------------------
    produced_.clear();
    kpis_.clear();
    kpis_["nStages"]        = static_cast<scalar>(N);
    kpis_["T_top"]          = T[0];
    kpis_["T_bottom"]       = T[N-1];
    kpis_["T_reflux"]       = TD;
    kpis_["V_boilup"]       = V[N-1];
    kpis_["V_top"]          = V[0];
    kpis_["x_reflux_LK"]    = xD[lk];
    kpis_["x_reboiler_LK"]  = xN[lk];
    kpis_["x_topTray_LK"]   = x[0][lk];
    kpis_["x_bottomTray_LK"]= x[N-2][lk];
    kpis_["Q_reboiler_kW"]  = QR;
    kpis_["Q_condenser_kW"] = QC;
    {
        //  THE PARTS' STREAMS (C589 slice 3a): total reflux draws nothing, so
        //  the overhead, the condensate and the reflux are one flow V[0], and
        //  the sump liquid is the boil-up (y = x on the cut).
        parts_.atTotalReflux = true;
        ColumnTopStates ts;
        ts.variant = "total";  ts.P = P;  ts.xD = xD;
        ts.Vtop = V[0];  ts.T1 = T[0];  ts.Tcond = TD;  ts.refluxF = Lreflux;
        publishColumnTop(parts_, ts);
        ColumnBottomStates bs;
        bs.P = P;  bs.Lsump = L[N-2];  bs.Tsump = T[N-2];  bs.xsump = x[N-2];
        bs.Vb = V[N-1];  bs.Tb = T[N-1];  bs.yb = y[N-1];
        publishColumnBottom(parts_, bs);
    }
    kpis_["alpha_mean"]     = alphaMean;
    kpis_["theoreticalStages_trays"] = Nt;
    kpis_["overallTrayEfficiency"]   = Eo;
    if (A_T > 0.0)
    {
        auto fOf = [&](std::size_t j)
        {
            const scalar rhoV = thermo.density(T[j], P, y[j], DensityPhase::Vapour);
            return V[j] * vapourMW(y[j]) / (rhoV * A_T) * std::sqrt(rhoV);
        };
        kpis_["fFactor_reboilerVapour"] = fOf(N - 1);
        kpis_["fFactor_topTray"]        = fOf(0);
        //  The superficial velocity of the bottom tray's vapour on the tower
        //  area -- the abscissa of a test report's pressure-drop plot.
        const scalar rhoVb = thermo.density(T[N-2], P, y[N-2], DensityPhase::Vapour);
        kpis_["u_bottomTray"] = V[N-2] * vapourMW(y[N-2]) / (rhoVb * A_T);
    }
    {
        scalar sum = 0.0, lo = 1e300, hi = -1e300;
        for (std::size_t j = 0; j + 1 < N; ++j)
        { sum += E[j]; lo = std::min(lo, E[j]); hi = std::max(hi, E[j]); }
        kpis_["E_MV_mean"] = sum / static_cast<scalar>(nTrays);
        if (computedE)
        {
            kpis_["E_MV_min"] = lo;
            kpis_["E_MV_max"] = hi;
            kpis_["efficiencyMarches"] = static_cast<scalar>(passes);
            scalar sOG = 0.0, sDry = 0.0, sPe = 0.0, sPsi = 0.0;
            for (std::size_t j = 0; j + 1 < N; ++j)
            { sOG += eff[j].EOG; sDry += eff[j].EMVdry; sPe += eff[j].Pe; sPsi += eff[j].psi; }
            const scalar nt = static_cast<scalar>(nTrays);
            kpis_["E_OG_mean"]     = sOG / nt;
            kpis_["E_MV_dry_mean"] = sDry / nt;
            kpis_["Pe_mean"]       = sPe / nt;
            if (entrainment) kpis_["psi_mean"] = sPsi / nt;
            if (effModel == TrayEfficiency::Model::SyedaChuang)
            {
                scalar sF = 0.0, sJ = 0.0, nOut = 0.0;
                for (std::size_t j = 0; j + 1 < N; ++j)
                { sF += eff[j].FSB; sJ += eff[j].fj; nOut += eff[j].ShOutOfRange ? 1.0 : 0.0; }
                kpis_["FSB_mean"] = sF / nt;
                kpis_["fj_mean"]  = sJ / nt;
                kpis_["trays_ShBelowPe40"] = nOut;
            }
            if (effModel == TrayEfficiency::Model::ChanFair)
            {
                scalar nPlug = 0.0;
                for (std::size_t j = 0; j + 1 < N; ++j) nPlug += eff[j].plugFlow ? 1.0 : 0.0;
                kpis_["trays_plugFlowLiquid"] = nPlug;
            }
        }
    }

    profile_ = UnitProfile{};
    profile_.xAxis = "stage";
    for (std::size_t j = 0; j < N; ++j)
    {
        profile_.columns["stage"].push_back(static_cast<scalar>(j + 1));
        profile_.columns["T"].push_back(T[j]);
        profile_.columns["E_MV"].push_back(E[j]);
        profile_.columns["V_kmol_h"].push_back(V[j] * 3600.0);
        for (std::size_t i = 0; i < n; ++i)
        {
            profile_.columns["x_" + thermo.comp(i).name()].push_back(x[j][i]);
            profile_.columns["y_" + thermo.comp(i).name()].push_back(y[j][i]);
        }
        if (computedE && j + 1 < N)
        {
            profile_.columns["E_OG"].push_back(eff[j].EOG);
            profile_.columns["Pe"].push_back(eff[j].Pe);
            profile_.columns["F_active"].push_back(eff[j].Fa);
            profile_.columns["sigma_efficiency"].push_back(sigmaEff[j]);
        }
        else if (computedE)
        {
            profile_.columns["E_OG"].push_back(1.0);
            profile_.columns["Pe"].push_back(0.0);
            profile_.columns["F_active"].push_back(0.0);
            profile_.columns["sigma_efficiency"].push_back(0.0);
        }
    }

    //  THE FIRST LAW HERE IS CONSISTENT BY CONSTRUCTION, NOT VERIFIED (RB-02,
    //  2026-11-12).  This block used to pass the reboiler's own envelope as a
    //  "second route" and print VERIFIED.  It is not one: the march defines
    //  every vapour rate V_j from Q_R (V_j = Q_R / (h_V - h_L) on the cut), so
    //  each cut -- the reboiler's included -- carries Q_R by definition and the
    //  condenser duty -Q_C = Q_R holds identically, for ANY Q_R.  Reviewed by
    //  inflating Q_R 10 %: the envelope was then violated by 64 kW and the
    //  report still said VERIFIED with a gap of 1e-13 kW.  No route that does
    //  not start from the march's own definition exists in this model, so the
    //  closure is published with NO second route and says why; the numbers are
    //  held by the case's golden and by an independent recomputation, never
    //  by this closure (result/ClosureVariable.H: "by construction -- not
    //  verified").
    {
        closures_.clear();
        closures_.push_back(reboilerClosure(-QC, std::nullopt, /*fullMesh=*/true, 0.0,
            "the total-reflux march defines every vapour rate V_j from Q_R, so"
            " every cut carries Q_R and -Q_C = Q_R holds identically; the"
            " reboiler's own envelope on the same traffic is Q_R again, so it"
            " is not a second route (a Q_R inflated by 10 % still closes to"
            " rounding)"));
    }

    //  ---- The hydraulics of the trays (flood approach, pressure drop) ---
    {
        std::vector<scalar> Vt(V);
        Vt[N-1] = 0.0;                          // the reboiler is not a tray
        hydraulicsPass(operDict, unit, thermo, P, T, x, y, Vt, L, 0, verbosity);
    }
    return bubbleOk ? 0 : 1;
}


// ===========================================================================
//   TOTAL REFLUX OVER A PACKED BED (`model totalReflux;` + `packing {}`).
//
//   The same closed column as above, with the trays replaced by a bed of
//   structured packing of height H.  On every cross-section of the bed the
//   component balances give y = x (total reflux), so the vapour composition
//   obeys the transfer-unit equation
//
//       dy/dz = (y*(x = y) - y) / H_OG(z)
//
//   with y* the vapour in equilibrium with the liquid crossing the same
//   section and H_OG from the Rocha-Bravo-Fair model (PackingRBF.H).  The
//   pressure falls up the bed by the bed's own pressure drop, and the TOP
//   pressure is the specification (a test report gives the head pressure),
//   so the bottom pressure is found by a secant on the march.  The vapour
//   molar flow is taken constant up the bed (stated; the two xylenes have
//   latent heats within a few per cent); the reboiler is an equilibrium
//   stage below the bed.  The DOF argument is the one above: boil-up +
//   reboiler liquid.
//
//   What a test report computes is published as the KPI `HETP`: the bed
//   height over the Fenske stages between the liquid at the top of the bed
//   (the reflux) and the liquid leaving its bottom, alpha the geometric mean
//   of the two ends (Schulz et al. 2018, section 2).
// ===========================================================================
int DistillationColumn::solveTotalRefluxPacked(const DictPtr& dict,
                                               const ThermoPackage& thermo,
                                               int verbosity)
{
    auto operDict = dict->subDict("operation");
    const std::string unit = dict->name();
    const std::size_t n = thermo.n();
    for (const char* k : {"feed", "inputStreams", "reaction"})
        if (dict->found(k))
            throw std::runtime_error("DistillationColumn '" + unit + "': a packed"
                " column at total reflux has no feed and no products (found `"
                + std::string(k) + "`).");
    for (const char* k : {"nStages", "feeds", "sideDraws", "refluxRatio", "distillateRate",
                          "feedStage", "murphreeEfficiency", "efficiency", "hydraulics"})
        if (operDict->found(k))
            throw std::runtime_error("DistillationColumn '" + unit + "': `" + k
                + "` belongs to a TRAY column; a packed bed is declared by"
                  " `packing {}` alone.");
    if (n != 2)
        throw std::runtime_error("DistillationColumn '" + unit + "': the packed"
            " total-reflux bed is implemented for a BINARY.");
    const scalar Ptop = operDict->lookupScalar("P", Dims::pressure);
    if (readCondenserType(operDict, unit, verbosity) != CondenserType::total)
        throw std::runtime_error("DistillationColumn '" + unit + "': total reflux"
            " is modelled with a TOTAL condenser.");

    auto tr = operDict->subDict("totalReflux");
    if (tr->lookupWordOrDefault("specifiedAt", "reboiler") != "reboiler")
        throw std::runtime_error("DistillationColumn '" + unit + "': "
            + registryRefusal::message("total-reflux composition location",
                tr->lookupWordOrDefault("specifiedAt", "reboiler"), {"reboiler"}, "Accepted"));
    sVector xN(n, 0.0);
    {
        auto comp = tr->subDict("composition");
        scalar s = 0.0;
        for (const auto& key : comp->keys())
        { const std::size_t i = thermo.indexOf(key); xN[i] = comp->lookupScalar(key); s += xN[i]; }
        if (!(s > 0.0))
            throw std::runtime_error("DistillationColumn '" + unit + "': totalReflux.composition is empty");
        for (auto& v : xN) v /= s;
        //  RB-01: a binary bed needs BOTH components at the reboiler; with
        //  one at zero the relative volatility and the HETP are undefined
        //  (NaN when the heavy key is absent, a meaningless number otherwise).
        for (std::size_t i = 0; i < n; ++i)
            if (!(xN[i] > 0.0))
                throw std::runtime_error("DistillationColumn '" + unit + "': totalReflux.composition has "
                    + thermo.comp(i).name() + " at " + std::to_string(xN[i]) + ": a binary packed bed"
                    " needs BOTH components present at the reboiler (a pure fluid has no relative"
                    " volatility and no HETP).  Give each a positive mole fraction.");
    }
    if (!tr->found("fFactor") || tr->found("boilupRate"))
        throw std::runtime_error("DistillationColumn '" + unit + "': a packed bed"
            " takes the boil-up as `fFactor` (the reboiler vapour on the tower"
            " area), and only that.");
    const scalar Fspec = tr->lookupScalar("fFactor");

    auto pk = operDict->subDict("packing");
    const std::string pmodel = pk->lookupWordOrDefault("model", "RochaBravoFair");
    if (pmodel != "RochaBravoFair" && pmodel != "Delft")
        throw std::runtime_error("DistillationColumn '" + unit + "': "
            + registryRefusal::message("packing model", pmodel, {"RochaBravoFair", "Delft"}, "Accepted"));
    const bool delft = (pmodel == "Delft");
    const scalar Dcol = pk->lookupScalar("diameter", Dims::length);
    const scalar Hbed = pk->lookupScalar("height", Dims::length);
    PackingRBF::Geometry pg;
    PackingDelft::Geometry dg;
    pg.ap    = pk->lookupScalar("specificArea");
    pg.eps   = pk->lookupScalar("voidFraction");
    pg.theta = packingRecord::angleDegrees(*pk) * constant::pi / 180.0;
    if (delft)
    {
        //  The Delft model reads the corrugation base and height and the
        //  element height (Fair et al. 2000, Table 2); its side follows.
        dg.ap = pg.ap; dg.eps = pg.eps; dg.alpha = pg.theta;
        dg.b   = pk->lookupScalar("corrugationBase", Dims::length);
        dg.h   = pk->lookupScalar("corrugationHeight", Dims::length);
        dg.hpe = pk->lookupScalar("elementHeight", Dims::length);
        dg.hpb = Hbed; dg.dc = Dcol;
        dg.Omega = pk->lookupScalarOrDefault("holeFraction", 0.0);
    }
    else
    {
        pg.S     = pk->lookupScalar("corrugationSide", Dims::length);
        const std::string surf = pk->lookupWordOrDefault("surface", "gauze");
        if (surf != "gauze" && surf != "sheetMetal")
            throw std::runtime_error("DistillationColumn '" + unit + "': "
                + registryRefusal::message("packing surface", surf, {"gauze", "sheetMetal"}, "Accepted"));
        pg.gauze = (surf == "gauze");
        if (!pg.gauze) pg.FSE = pk->lookupScalar("surfaceEnhancement");
    }
    const std::size_t lk = pk->found("lightKey") ? thermo.indexOf(pk->lookupWord("lightKey")) : 0;
    const std::size_t hk = 1 - lk;
    if (!thermo.hasLiquidViscosity())
        throw std::runtime_error("DistillationColumn '" + unit + "': the packing"
            " model needs a liquid viscosity -- `transport { liquid { viscosity { } } }`"
            " in the package, or a measured mixture value (`viscosity { measured {"
            " <name> { use method; reason \"...\"; } } }`).");
    columnTypedProperties::requireEffectiveLiquidDiffusivity(thermo, "DistillationColumn '" + unit + "': ");
    if (!thermo.hasTransport() || !thermo.hasDiffusivity() || !thermo.hasSurfaceTension())
        throw std::runtime_error("DistillationColumn '" + unit + "': the packing"
            " model needs the vapour viscosity and diffusivity and the surface"
            " tension from the package (`transport {}`).");
    const int nSeg = static_cast<int>(pk->lookupScalarOrDefault("segments", 200.0));
    const scalar A_T = 0.25 * constant::pi * Dcol * Dcol;

    auto bubbleAt = [&](const sVector& xl, scalar P, scalar Tg)
    { bool ok = true; return bubbleTWithItsVapour(thermo, xl, P, Tg, 1.0e-12, &ok); };
    auto eqVap = [&](const sVector& xl, scalar T, scalar P)
    { return normalisedVapour(stageVapourK(thermo, T, P, xl), xl); };
    auto MWof = [&](const sVector& z)
    { scalar m = 0.0; for (std::size_t i = 0; i < n; ++i) m += z[i] * thermo.comp(i).MW(); return m; };
    auto composition = [&](scalar ylk)
    { sVector v(n, 0.0); v[lk] = ylk; v[hk] = 1.0 - ylk; return v; };

    struct Point { scalar z, y, P, T, ystar, HOG, HETP, dP, hL, beta, F, uL, lambda, flood; };
    std::vector<Point> prof;
    scalar Vmol = 0.0, TN = 0.0;

    //  Local state of the bed at liquid = vapour composition y.
    auto local = [&](scalar y, scalar P, scalar Tg, Point& p)
    {
        const sVector x = composition(y);
        p.y = y; p.P = P;
        p.T = bubbleAt(x, P, Tg);
        const sVector ys = eqVap(x, p.T, P);
        p.ystar = ys[lk];
        //  lambda = m G/L = m at total reflux; m from the local slope.
        const scalar h = std::min({1.0e-4, 0.5 * y, 0.5 * (1.0 - y)});
        auto ystarOf = [&](scalar xv) { const sVector xx = composition(xv);
            return eqVap(xx, bubbleAt(xx, P, p.T), P)[lk]; };
        p.lambda = (h > 0.0) ? (ystarOf(y + h) - ystarOf(y - h)) / (2.0 * h) : 1.0;
        const sVector yv = composition(y);
        const scalar rhoG = thermo.density(p.T, P, yv, DensityPhase::Vapour);
        const scalar rhoL = TrayHydraulics::liquidDensity(thermo, p.T, P, x).rho;
        const scalar MV = MWof(yv), ML = MWof(x);
        PackingRBF::State st;
        st.UGs = Vmol * MV / (rhoG * A_T);
        st.ULs = Vmol * ML / (rhoL * A_T);
        st.rhoG = rhoG; st.rhoL = rhoL;
        st.muG = thermo.viscosityGas(p.T, yv);
        st.muL = liquidProperty::evaluate(thermo, liquidProperty::Property::viscosity, p.T, P, x).value;
        st.sigma = liquidProperty::evaluate(thermo, liquidProperty::Property::surfaceTension, p.T, P, x).value;
        st.DG = thermo.diffusivityGas(p.T, P, 0, 1);
        st.DL = liquidProperty::evaluate(thermo, liquidProperty::Property::diffusivity, p.T, P, x).value;   // the declared quantity (C398 (d))
        st.lambda = p.lambda;
        const PackingRBF::Result r = delft ? PackingDelft::evaluate(dg, st)
                                           : PackingRBF::evaluate(pg, st);
        if (r.flooded)
        {
            std::ostringstream o;
            o << "DistillationColumn '" << unit << "': the packed bed FLOODS (no"
                 " Rocha-Bravo-Fair holdup below " << pg.dPflood << " Pa/m) at F = "
              << st.UGs * std::sqrt(rhoG) << " (m/s)(kg/m3)^0.5, P = " << P * 1.0e-5
              << " bar.";
            throw std::runtime_error(o.str());
        }
        p.HOG = r.HOG; p.HETP = r.HETP; p.dP = r.dP; p.hL = r.hL;
        p.beta = r.ae / pg.ap;
        p.F = st.UGs * std::sqrt(rhoG);
        p.uL = st.ULs * 3600.0;                 // m3/(m2 h)
        p.flood = r.dP / pg.dPflood;
    };

    //  One march from the reboiler up the bed, given the bottom pressure.
    auto march = [&](scalar Pb)
    {
        prof.clear();
        TN = bubbleAt(xN, Pb, 350.0);
        const sVector yb = eqVap(xN, TN, Pb);
        const scalar rhoV = thermo.density(TN, Pb, yb, DensityPhase::Vapour);
        Vmol = Fspec * A_T * std::sqrt(rhoV) / MWof(yb);
        const scalar dz = Hbed / nSeg;
        scalar y = yb[lk], P = Pb, T = TN;
        for (int k = 0; k <= nSeg; ++k)
        {
            Point p; p.z = k * dz;
            local(y, P, T, p);
            prof.push_back(p);
            if (k == nSeg) break;
            //  Midpoint (RK2) on (y, P).
            Point q; q.z = p.z + 0.5 * dz;
            const scalar ym = y + 0.5 * dz * (p.ystar - y) / p.HOG;
            const scalar Pm = P - 0.5 * dz * p.dP;
            local(ym, Pm, p.T, q);
            y += dz * (q.ystar - ym) / q.HOG;
            P -= dz * q.dP;
            T = q.T;
        }
        return prof.back().P;
    };

    //  The bottom pressure is found by BISECTION between the declared top
    //  pressure and the top plus the flooding drop over the whole bed.  The
    //  top pressure a march reaches rises with the bottom one; a trial whose
    //  bed floods is a bottom pressure that is too LOW (lower pressure, faster
    //  vapour), so it is bracketed rather than abandoned.  A secant could step
    //  below the declared top and flood a trial bed the real one never sees.
    scalar Plo = Ptop, Phi = Ptop + pg.dPflood * Hbed;
    auto topGap = [&](scalar Pb, bool& flooded)
    {
        flooded = false;
        try { return march(Pb) - Ptop; }
        catch (const std::exception&) { rethrowHardRefusal(); flooded = true; return -1.0; }
    };
    bool fl = false;
    if (topGap(Phi, fl) < 0.0 || fl)
        throw std::runtime_error("DistillationColumn '" + unit + "': the packed bed"
            " floods at this boil-up even with the flooding pressure drop over its"
            " whole height -- no steady bed exists.");
    int it = 0;
    scalar g1 = 1.0;
    for (; it < 80; ++it)
    {
        const scalar Pm = 0.5 * (Plo + Phi);
        g1 = topGap(Pm, fl);
        if (g1 < 0.0 || fl) Plo = Pm; else Phi = Pm;
        if (!fl && std::abs(g1) <= 1.0e-9 * Ptop) break;
        if (Phi - Plo <= 1.0e-10 * Ptop) break;
    }
    g1 = topGap(Phi, fl);                   // publish a converged, unflooded bed
    if (fl || std::abs(g1) > 1.0e-6 * Ptop)
        throw std::runtime_error("DistillationColumn '" + unit + "': the bed's"
            " bottom pressure did not settle so that its top is at the declared P.");

    //  ---- What the test report computes --------------------------------
    const Point& top = prof.back();
    const Point& bot = prof.front();
    auto alphaAt = [&](const Point& p)
    { const sVector K = stageVapourK(thermo, p.T, p.P, composition(p.y)); return K[lk] / K[hk]; };
    const scalar alpha = std::sqrt(alphaAt(top) * alphaAt(bot));
    const scalar xT = top.y, xB = bot.y;      // reflux; liquid leaving the bed
    const scalar Nt = std::log((xT / (1.0 - xT)) / (xB / (1.0 - xB))) / std::log(alpha);
    const scalar HETP = Hbed / Nt;
    scalar sHETP = 0.0, sdP = 0.0, sBeta = 0.0, sHL = 0.0, sUL = 0.0, maxFlood = 0.0;
    for (const auto& p : prof)
    { sHETP += p.HETP; sdP += p.dP; sBeta += p.beta; sHL += p.hL; sUL += p.uL; maxFlood = std::max(maxFlood, p.flood); }
    const scalar np = static_cast<scalar>(prof.size());

    //  Duties: constant molar boil-up through the bed, total condenser.
    const sVector yb = composition(bot.y);
    const ColumnEnthalpy hs = columnEnthalpySurface(thermo, bot.P, {{TN, xN}});
    const scalar QR = Vmol * (hs.hV(yb, TN) - hs.hL(yb, bubbleAt(yb, bot.P, TN)));

    std::ostringstream rep;
    rep << "\n=============  DistillationColumn (total reflux, packed bed)  =============\n"
        << (delft ? std::string("  Delft model (Olujic et al. 1999; working equations of Fair et al., IECR 39 (2000) 1788, Tables 2 and 4)")
                  : std::string("  Rocha-Bravo-Fair (IECR 32 (1993) 641; 35 (1996) 1660), ")
                    + (pg.gauze ? "gauze area (1996 Eq 14)" : "sheet-metal area (1996 Eq 10)")) << "\n"
        << std::fixed << std::setprecision(4)
        << "  bed " << Hbed << " m, D " << Dcol << " m, a_p " << pg.ap << ", eps " << pg.eps
        << ", theta " << pg.theta * 180.0 / constant::pi << " deg"
        << (delft ? ", b " + std::to_string(dg.b * 1000.0) + " mm, h " + std::to_string(dg.h * 1000.0)
                    + " mm, element " + std::to_string(dg.hpe) + " m"
                  : ", S " + std::to_string(pg.S * 1000.0) + " mm") << "\n"
        << "  top " << top.P * 1.0e-5 << " bar (declared), bottom " << bot.P * 1.0e-5
        << " bar (" << it + 1 << " marches)\n\n"
        << "      z [m]    P [mbar]   T [K]    y(" << thermo.comp(lk).name()
        << ")   F      u_L[m/h]  HETP[m]  dP[mbar/m]  a_e/a_p\n";
    for (std::size_t k = 0; k < prof.size(); k += std::max<std::size_t>(1, prof.size() / 10))
    {
        const auto& p = prof[k];
        rep << "    " << std::setw(7) << std::setprecision(3) << p.z << "  "
            << std::setw(9) << std::setprecision(3) << p.P * 1.0e-2 << "  "
            << std::setw(7) << std::setprecision(2) << p.T << "  "
            << std::setw(8) << std::setprecision(5) << p.y << "  "
            << std::setw(6) << std::setprecision(3) << p.F << "  "
            << std::setw(7) << std::setprecision(3) << p.uL << "  "
            << std::setw(7) << std::setprecision(4) << p.HETP << "  "
            << std::setw(8) << std::setprecision(3) << p.dP * 0.01 << "  "
            << std::setw(7) << std::setprecision(3) << p.beta << "\n";
    }
    rep << std::defaultfloat << std::setprecision(6)
        << "\n  HETP (bed height / Fenske stages, alpha " << alpha << "): " << HETP << " m\n"
        << "  Pressure drop " << (bot.P - top.P) * 1.0e-2 / Hbed << " mbar/m; highest dP/dP_flood "
        << maxFlood << "\n"
        << "  Vapour molar flow taken constant up the bed; liquid in plug flow.\n"
        << "==========================================================================\n\n";
    std::cout << rep.str();

    produced_.clear();
    kpis_.clear();
    kpis_["HETP"] = HETP;
    kpis_["HETP_local_mean"] = sHETP / np;
    kpis_["theoreticalStages_bed"] = Nt;
    kpis_["alpha_mean"] = alpha;
    kpis_["dP_bed_mbar_per_m"] = (bot.P - top.P) * 1.0e-2 / Hbed;
    kpis_["dP_over_dPflood_max"] = maxFlood;
    kpis_["P_bottom_bar"] = bot.P * 1.0e-5;
    kpis_["fFactor_bedBottom"] = bot.F;
    kpis_["fFactor_bedTop"] = top.F;
    kpis_["uL_mean_m3_m2h"] = sUL / np;
    kpis_["holdup_mean"] = sHL / np;
    kpis_["aeOverAp_mean"] = sBeta / np;
    kpis_["T_top"] = top.T;
    kpis_["T_bottom"] = TN;
    kpis_["x_reflux_LK"] = xT;
    kpis_["x_belowBed_LK"] = xB;
    kpis_["x_reboiler_LK"] = xN[lk];
    kpis_["V_boilup"] = Vmol;
    kpis_["Q_reboiler_kW"] = QR;
    kpis_["Q_condenser_kW"] = -QR;
    parts_.atTotalReflux = true;      // a packed bed has no stage states: graph only, no streams

    profile_ = UnitProfile{};
    profile_.xAxis = "z";
    for (const auto& p : prof)
    {
        profile_.columns["z"].push_back(p.z);
        profile_.columns["P"].push_back(p.P);
        profile_.columns["T"].push_back(p.T);
        profile_.columns["y_" + thermo.comp(lk).name()].push_back(p.y);
        profile_.columns["HETP"].push_back(p.HETP);
        profile_.columns["dP_Pa_per_m"].push_back(p.dP);
        profile_.columns["F"].push_back(p.F);
    }
    //  Q_condenser = -Q_reboiler is ASSIGNED above (constant molar vapour up
    //  the bed, stated in the report), so the energy closure holds by
    //  construction here too; the tray path publishes that classification and
    //  the packed bed now does (RB-05, 2026-11-12).  The two duties are not
    //  independent: the real condenser sees latent heats at the top
    //  composition, which differ from the bottom's.
    closures_.clear();
    closures_.push_back(reboilerClosure(QR, std::nullopt, /*fullMesh=*/true, 0.0,
        "the packed bed takes the vapour molar flow constant up the bed and sets"
        " Q_condenser = -Q_reboiler by assignment, so the closure holds for any"
        " Q_reboiler; the condenser's own latent heat at the top composition is"
        " not computed"));
    (void)verbosity;
    return 0;
}


// ===========================================================================
//   A PACKING RECORD (C398 slice (e), PackingRecord.H).
//
//   When `packing {}` names a `record`, both packed solvers (the
//   transfer-unit bed above, the rate-based segments in RateBasedSegment.cpp)
//   read a COPY of this unit's dictionary whose packing block is the resolved
//   inline form, so a record-backed bed and an inline one go through the same
//   lookups and give the same doubles.  The case's own dictionary then
//   carries the copy's reads back, so the unread-key audit of its
//   `operation {}` judges what the solver consulted.  No `record`: the
//   resolver returns nullptr and the column reads the case's dictionary
//   exactly as before.  (Defined here, at the end of the file, so that no
//   line a lesson cites by file:line moves.)
// ===========================================================================
int DistillationColumn::solvePackedReadingRecord(const DictPtr& dict,
                                                 const ThermoPackage& thermo,
                                                 int verbosity,
                                                 bool rateBased)
{
    const DictPtr resolved = packingRecord::resolveUnit(dict, verbosity);
    if (!resolved) packingRecord::checkInlineRanges(dict);
    const DictPtr& use = resolved ? resolved : dict;
    const int rc = rateBased ? solveRateBased(use, thermo, verbosity)
                             : solveTotalReflux(use, thermo, verbosity);
    if (resolved)
    {
        //  The geometry a record-backed bed was solved with is not in the
        //  case's block, so the run publishes it: the GUI's stage sheet draws
        //  the corrugation angle and labels the area and void fraction from
        //  these, never from a block that does not hold them.  (An inline bed
        //  publishes nothing new: its block IS the resolved geometry.)
        auto pk = resolved->subDict("operation")->subDict("packing");
        kpis_["packing_specificArea_m2_m3"]  = pk->lookupScalar("specificArea");
        kpis_["packing_voidFraction"]        = pk->lookupScalar("voidFraction");
        if (pk->found("corrugationAngle"))      // a Billet-Schultes bed has none
            kpis_["packing_corrugationAngle_deg"] = packingRecord::angleDegrees(*pk);
        packingRecord::transferReads(*resolved, *dict);
    }
    return rc;
}

} // namespace Choupo
