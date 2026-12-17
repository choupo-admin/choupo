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

namespace Choupo
{
using namespace columnInternal;

void DistillationColumn::hydraulicsPass(const DictPtr&              operDict,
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
                                        const TrayHydraulics::TwoLiquids* split)
{
    if (!operDict->found("hydraulics")) return;

    const auto geo = TrayHydraulics::readGeometry(operDict->subDict("hydraulics"));
    if (geo.valve)
    {
        //  A valve tray declared for the computed efficiency alone (no Klein keys) is not asked to be
        //  rated: say which keys the rating needs, publish nothing.
        const std::string missing = TrayHydraulics::valveKeysMissing(geo);
        if (!missing.empty())
        {
            if (verbosity >= 1)
                std::cout << "  [hydraulics] " << unitName << ": valve tray, hydraulics not run -- Klein's rating needs "
                          << missing << " (the computed efficiency reads this geometry without them).\n";
            return;
        }
    }
    const auto res =
        TrayHydraulics::evaluate(thermo, P, T, x, y, V, L, geo, feedStage, split);
    if (res.stages.empty()) return;
    //  C574: say which trays were priced as two liquid layers (never silent).
    if (res.twoLiquidTrays > 0 && verbosity >= 1)
        std::cout << "  [hydraulics] " << unitName << ": " << res.twoLiquidTrays
                  << " tray(s) hold two liquids (stages " << res.twoLiquidFirst
                  << " to " << res.twoLiquidLast << "); each layer's density and"
                     " surface tension is priced at its own composition -- the tray"
                     " reads the layers' total mass over total volume and the LOWER"
                     " surface tension (Theory Guide sec:transport-gammagamma).\n";

    TrayHydraulics::report(res, geo, verbosity);

    //  WHAT THE LIQUID DENSITIES LEFT OUT (C79), gathered over the trays here
    //  and the overhead condensate below, and announced ONCE after both.
    std::string dropped    = res.liquidDensityDropped;
    scalar      droppedMax = res.liquidDensityDroppedMax;

    kpis_["diameter"]          = res.diameter;
    //  THE TRAY SPACING, ONE HOME (C737 S4a, review S2-1).  It is the case's `hydraulics {}` value or
    //  the assumed 0.50 m; it sets the flood capacity and the tower height, so the sizing pass reads it
    //  from here and refuses a `designRules traySpacing` that disagrees.
    kpis_["traySpacing"]       = geo.traySpacing;
    //  HOW MANY TRAYS THERE ACTUALLY ARE, from the pass that ENUMERATES them.
    //  `nStages` counts equilibrium stages and the two conventions do not
    //  agree: this solver's stage list carries the reboiler and not the
    //  condenser, so `nStages - 2` is short by one and `nStages - 1` is right
    //  only for a total condenser.  `TrayHydraulics` decides what is a tray by
    //  asking whether the stage carries vapour traffic, which is the fact
    //  itself rather than a rule about the fact -- so the count is published
    //  from there and nothing downstream re-derives it.
    kpis_["nTrays"]            = static_cast<scalar>(res.stages.size());
    //  WHICH MODE THE PASS RAN IN, as a fact rather than something a reader
    //  downstream infers by comparing numbers.  In DESIGN mode `diameter` is
    //  the widest tray's requirement; in RATING mode it is the author's
    //  declaration and may be NARROWER than a section needs -- `column10`
    //  runs at 1.1 m and floods.  A sizer told only the number would print
    //  the same basis sentence for both, and one of the two would be false.
    kpis_["diameterDesigned"]  = res.designed ? 1.0 : 0.0;
    //  THE TWO SECTIONS TRAVEL AS DATA (2026-09-07).  Until this line the
    //  hydraulics' whole answer reached the reader as a console table and
    //  died there: nothing downstream -- no KPI, no result block, no golden,
    //  no sizer -- could see that the trays above and below the feed want
    //  different diameters.  A column cannot be SIZED from a printed table.
    //
    //  Zero is not published: a column whose feed sits above every tray has
    //  no rectifying section, and a KPI of 0.0 m would be a claim about a
    //  diameter rather than the absence of one.
    if (res.diameterRectifying > 0.0)
        kpis_["diameter_rectifying"] = res.diameterRectifying;
    if (res.diameterStripping > 0.0)
        kpis_["diameter_stripping"]  = res.diameterStripping;
    kpis_["floodApproach_max"] = res.floodApproachMax;
    kpis_["floodStage"]        = static_cast<scalar>(res.floodStage);
    //  A valve tray without `aerationFactor` has NO stage dP and no downcomer backup (C737 S2b): the
    //  KPIs are not published, never zero.
    if (!geo.valve || res.wetComputed)
    {
        kpis_["dP_column_kPa"]     = res.dPColumn / 1000.0;
        kpis_["downcomerBackup_max_mm"] = res.backupMax;
        kpis_["downcomerFloodStages"]   = static_cast<scalar>(res.nDcFlood);
    }
    if (res.weepChecked) kpis_["weepingStages"] = static_cast<scalar>(res.nWeeping);
    if (geo.valve)
    {
        //  Fair's approach on the NET area, averaged over the trays (a vendor's published column figure
        //  may be another definition -- the report says so).  Weeping is NOT checked: the counts below
        //  are Klein's regimes, not a weep verdict.
        kpis_["trayTypeValve"]          = 1.0;
        //  The valves per tray: the declared count, or the one the open area gives at the tower
        //  diameter (holeAreaFraction x A_a / (pi d^2/4)), rounded up to a whole valve.
        {
            const scalar Ah = TrayHydraulics::layout(geo, res.diameter).Ah;
            const scalar a1 = 0.25 * constant::pi * geo.holeDiameter * geo.holeDiameter;
            if (geo.holeDiameter > 0.0 && a1 > 0.0)
                kpis_["valvesPerTray"] = (geo.numberOfValves > 0.0) ? geo.numberOfValves
                                                                    : std::ceil(Ah / a1 - 1e-9);
        }
        kpis_["floodApproach_mean"]     = res.floodApproachMean;
        kpis_["valvesClosedStages"]     = static_cast<scalar>(res.valvesClosedStages);
        kpis_["valvesFullyOpenStages"]  = static_cast<scalar>(res.valvesFullyOpenStages);
        kpis_["U_CBP_min"]              = res.U_CBPmin;
        kpis_["F_CBP_hole_Pa05"]        = res.stages.empty() ? 0.0 : res.stages.front().F_CBP;
        kpis_["F_CBP_active_Pa05"]      = res.stages.empty() ? 0.0 : res.stages.front().F_CBPactive;
        kpis_["uOverCBP_min"]           = res.uOverCBPmin;
    }

    //  THE OVERHEAD CONDENSATE, AS A VOLUME PER SECOND -- what a reflux drum
    //  is sized on (2026-09-07).
    //
    //  WHY IT IS PUBLISHED HERE.  A drum holds LIQUID, and the only place in
    //  this run that can price a liquid volume is where the thermo package
    //  is: the sizing pass receives KPIs, a material and a dict, and no
    //  package at all.  `VesselSize`, which the drum otherwise resembles,
    //  builds an IDEAL-GAS volumetric flow (N R T / P) from a molar-flow KPI;
    //  applied to a condensate that is wrong by about three orders of
    //  magnitude, so the drum could not simply reuse it.
    //
    //  WHAT IT IS, EXACTLY.  V[0] is the vapour leaving the top tray, which
    //  is the whole of what the condenser condenses; for a total condenser it
    //  is the reflux plus the distillate.  Its composition is y[0] and it
    //  arrives in the drum as a liquid of that composition.  The density is
    //  taken at the TOP-TRAY temperature T[0], which is the nearest state
    //  this pass holds -- the condensate's own bubble point is a degree or so
    //  below it.  The sizer's basis sentence says so, so the state the number
    //  was evaluated at travels with the number rather than being remembered.
    //
    //  A package that cannot supply a liquid density publishes NOTHING here
    //  and the drum sizer refuses by name; the pass itself does not fail,
    //  because the diameters above are a complete answer without it.
    //  UNDER A PARTIAL CONDENSER (C589 S1) V[0] is the distillate VAPOUR, not
    //  what condenses: the drum holds the condensed liquid, the reflux L[0]
    //  at x[0].  The total condenser is unchanged.
    const bool partialDrum =
        (readCondenserType(operDict, unitName, 0) == CondenserType::partial);
    const scalar Fcond = partialDrum ? (L.empty() ? 0.0 : L[0])
                                     : (V.empty() ? 0.0 : V[0]);
    const sVector& zcond = partialDrum ? x[0] : y[0];
    if (!V.empty() && Fcond > 0.0)
    {
        const std::size_t nc = thermo.n();
        scalar MW_V = 0.0;
        for (std::size_t i = 0; i < nc; ++i) MW_V += zcond[i] * thermo.comp(i).MW();
        try
        {
            //  THE SAME DOOR AS THE TRAYS' LIQUID (C79): a condensate that
            //  carries a component above its critical temperature is priced
            //  over the rest, renormalised, and what was left out joins the
            //  announcement below.  Its MASS is counted whole.
            const TrayHydraulics::LiquidDensity lq =
                TrayHydraulics::liquidDensity(thermo, T[0], P, zcond);
            const scalar rho = lq.rho;                                  // kg/m3
            if (rho > 0.0 && std::isfinite(rho))
            {
                //  V is kmol/s and MW kg/kmol, so the product is kg/s.
                kpis_["Q_condensate_m3_s"] = Fcond * MW_V / rho;
                TrayHydraulics::noteDropped(lq, dropped, droppedMax);
            }
        }
        catch (const std::exception&)
        {
            rethrowHardRefusal();   // C398 TG-01: a hard refusal is never a number
            //  Silent HERE and named THERE: the drum sizer is the surface
            //  that owes the reader a sentence, because it is the one whose
            //  answer is missing.  Raising an advisory from this pass would
            //  put a caveat on every column that declares hydraulics and
            //  never asks to be sized.
        }
    }

    //  THE ANNOUNCEMENT (C79).  No iterate in the sentence -- the fraction
    //  moves with every pass of a recycle, and an advisory per digit is a
    //  wall of lines the reader cannot rank -- so the sentence names the RULE
    //  and the components, and the largest share left out on any tray (or in
    //  the condensate) is the KPI it names.  Raised only when something WAS
    //  left out, so a column whose liquid the package prices whole says
    //  nothing new and publishes nothing new.
    if (!dropped.empty())
    {
        kpis_["liquidDensityUnpricedFraction_max"] = droppedMax;
        const std::string msg =
            "the tray hydraulics' liquid density (every tray's, and the"
            " overhead condensate's where one is published) is taken over the"
            " components the package can price, renormalised: " + dropped + " ha"
            + (dropped.find(',') != std::string::npos ? "ve" : "s")
            + " no liquid density there -- a component above its critical"
              " temperature has no saturated-liquid molar volume.  The MASS"
              " traffic still counts every component, so what the"
              " approximation touches is the density.  The largest excluded"
              " mole fraction is the KPI `liquidDensityUnpricedFraction_max`";
        //  ONCE PER PROCESS, AND NOT BEHIND THE VERBOSITY: a recycle runs
        //  this column quietly on every pass but the last, so a line gated
        //  on the pass's verbosity was raised silently and never printed.
        if (AdvisoryLog::instance().addAnnouncedOnce(
                "hydraulicsDensity:" + unitName, "approximation", "warning",
                "distillationColumn '" + unitName + "' hydraulics", msg))
            std::cerr << "  [hydraulics] " << unitName << ": " << msg << ".\n";
    }

    //  THE SURFACE TENSION'S LEFT-OUT COMPONENTS (C398 A4), announced as the
    //  density's are: a component above its critical temperature has no
    //  liquid surface; the trays' surface tension is the rest's.
    if (!res.surfaceTensionDropped.empty())
    {
        kpis_["surfaceTensionUnpricedFraction_max"] = res.surfaceTensionDroppedMax;
        const std::string msg =
            "the tray hydraulics' surface tension is the package's over the"
            " components that have a liquid surface at each tray's temperature,"
            " renormalised: " + res.surfaceTensionDropped + " ha"
            + (res.surfaceTensionDropped.find(',') != std::string::npos ? "ve" : "s")
            + " none there -- a component above its critical temperature has no"
              " liquid surface.  The largest excluded mole fraction is the KPI"
              " `surfaceTensionUnpricedFraction_max`";
        if (AdvisoryLog::instance().addAnnouncedOnce(
                "hydraulicsSurfaceTension:" + unitName, "approximation", "warning",
                "distillationColumn '" + unitName + "' hydraulics", msg))
            std::cerr << "  [hydraulics] " << unitName << ": " << msg << ".\n";
    }

    // The profile carries one row per stage; a non-tray stage (condenser,
    // reboiler) leaves zeros rather than pretending to have hydraulics.
    const std::size_t N = T.size();
    auto& fa = profile_.columns["floodApproach"];
    auto& dp = profile_.columns["dP_Pa"];
    auto& hb = profile_.columns["h_backup_mm"];
    //  The surface tension each tray was rated on and the share of its liquid
    //  left out of it (C398 A4: one surface tension per tray, published so a
    //  gate can hold it against the efficiency's and the left-out rule).
    auto& sg = profile_.columns["sigma"];
    auto& su = profile_.columns["sigma_unpricedFraction"];
    fa.assign(N, 0.0); dp.assign(N, 0.0); hb.assign(N, 0.0); sg.assign(N, 0.0); su.assign(N, 0.0);
    for (const auto& st : res.stages)
    {
        fa[st.index - 1] = st.floodApproach;
        dp[st.index - 1] = st.dP;
        hb[st.index - 1] = st.h_b;
        sg[st.index - 1] = st.sigma;
        su[st.index - 1] = st.sigmaUnpriced;
    }
    if (geo.valve)
    {
        //  The valve tray's per-tray report (C737 S2b); a tray with no stage dP leaves no dP column.
        auto& rg = profile_.columns["valveRegime"];
        auto& uc = profile_.columns["uOverCBP"];
        auto& ucb = profile_.columns["U_CBP"];
        auto& hd = profile_.columns["h_d_mm"];
        auto& fv = profile_.columns["F_va"];
        rg.assign(N, 0.0); uc.assign(N, 0.0); ucb.assign(N, 0.0); hd.assign(N, 0.0); fv.assign(N, 0.0);
        for (const auto& st : res.stages)
        {
            rg[st.index - 1] = static_cast<scalar>(st.valveRegime);
            uc[st.index - 1] = st.uOverCBP;
            ucb[st.index - 1] = st.U_CBP;
            hd[st.index - 1] = st.h_d;
            fv[st.index - 1] = st.F_va;
        }
        if (res.wetComputed)
        {
            auto& hw = profile_.columns["h_wet_mm"];
            hw.assign(N, 0.0);
            for (const auto& st : res.stages) hw[st.index - 1] = st.h_wet;
        }
        else
        {
            profile_.columns.erase("dP_Pa");
            profile_.columns.erase("h_backup_mm");
        }
    }
}

} // namespace Choupo
