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

#include "TrayHydraulics.H"
#include "thermo/PropertyDomainError.H"
#include "core/PropertySourceLog.H"
#include "thermo/LiquidPropertyDoor.H"

#include "core/Constants.H"
#include "thermo/PricedDensity.H"
#include "thermo/ThermoPackage.H"

#include <algorithm>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <stdexcept>

namespace Choupo
{

namespace
{
    constexpr scalar g_acc = 9.80665;      // m/s^2

    // Fair's flooding capacity chart, in the algebraic form of
    // Lygeros & Magoulas (1986).  TS in mm, F_LV dimensionless, C_SB in m/s.
    scalar cSB_fair(scalar TS_mm, scalar F_LV)
    {
        return 0.0105 + 8.127e-4 * std::pow(TS_mm, 0.755)
                      * std::exp(-1.463 * std::pow(F_LV, 0.842));
    }

    //  A HYDRAULIC NUMBER THAT IS NOT FINITE IS NOT PUBLISHED (C79).  It
    //  refuses by name -- the tray, the quantity, and the state it was built
    //  from -- because a NaN that reaches a KPI prints as "0.0 % of flood"
    //  or "dP -nan" at exit 0, and a NaN that reaches `std::max` quietly
    //  loses to a zero and turns into a different, misleading refusal.
    void requireFinite(scalar v, const char* what,
                       const TrayHydraulics::Stage& s)
    {
        if (std::isfinite(v)) return;
        std::ostringstream o;
        o << "TrayHydraulics: stage " << s.index << ": " << what
          << " is not a finite number (" << v << ") -- it is not published."
             "  The tray state it was built from: rho_L = " << s.rhoL
          << " kg/m3, rho_V = " << s.rhoV << " kg/m3, sigma = " << s.sigma
          << " N/m";
        throw std::runtime_error(o.str());
    }
}


TrayHydraulics::LiquidDensity
TrayHydraulics::liquidDensity(const ThermoPackage& thermo, scalar T, scalar P,
                              const sVector& x)
{
    //  WHICH COMPONENTS: `pricedDensity` decides, the one home.  This
    //  function computes no density of its own.
    const pricedDensity::Selection sel =
        pricedDensity::select(thermo, T, P, x, DensityPhase::Liquid);
    if (!(sel.keptFraction > 0.0))
    {
        std::ostringstream o;
        o << "TrayHydraulics: no component of the liquid has a liquid density"
             " at T = " << T << " K, P = " << P * 1.0e-5 << " bar (left out: "
          << sel.dropped << ") -- the tray cannot be rated";
        throw std::runtime_error(o.str());
    }
    LiquidDensity d;
    d.dropped         = sel.dropped;
    d.droppedFraction = sel.droppedFraction
                      / (sel.keptFraction + sel.droppedFraction);
    //  Nothing left out: the question is the one it always was, asked of
    //  the composition itself, so the answer is unchanged to the bit.
    d.rho = liquidProperty::evaluate(thermo, liquidProperty::Property::density, T, P,
                           sel.droppedFraction > 0.0 ? sel.zPriced : x, nullptr, sel.dropped).value;
    return d;
}


TrayHydraulics::LiquidDensity
TrayHydraulics::surfaceTension(const ThermoPackage& thermo, scalar T, scalar P,
                               const sVector& x)
{
    sVector kept(x.size(), 0.0);
    scalar keptSum = 0.0, droppedSum = 0.0;
    std::string dropped;
    for (std::size_t i = 0; i < x.size() && i < thermo.n(); ++i)
    {
        if (!(x[i] > 0.0)) continue;
        const scalar Tc = thermo.comp(i).Tc();
        if (Tc > 0.0 && T >= Tc)
        {
            droppedSum += x[i];
            dropped += (dropped.empty() ? "" : ", ") + thermo.comp(i).name();
        }
        else { kept[i] = x[i]; keptSum += x[i]; }
    }
    if (!(keptSum > 0.0))
        throw std::runtime_error("TrayHydraulics: no component of the liquid has a liquid"
            " surface at T = " + std::to_string(T) + " K (every one is above its critical"
            " temperature) -- the tray cannot be rated");
    LiquidDensity d;    // the same three fields: value, what was left out, its share
    d.dropped = dropped;
    d.droppedFraction = droppedSum / (keptSum + droppedSum);
    if (droppedSum > 0.0) for (auto& v : kept) v /= keptSum;
    d.rho = liquidProperty::evaluate(thermo, liquidProperty::Property::surfaceTension, T, P,
                                     droppedSum > 0.0 ? kept : x, nullptr, dropped).value;
    return d;
}


void TrayHydraulics::noteDropped(const LiquidDensity& d, std::string& names,
                                 scalar& maxFraction)
{
    if (d.dropped.empty()) return;
    maxFraction = std::max(maxFraction, d.droppedFraction);
    std::istringstream in(d.dropped);
    std::string name;
    while (std::getline(in, name, ','))
    {
        const auto b = name.find_first_not_of(' ');
        if (b == std::string::npos) continue;
        name = name.substr(b);
        const std::string have = ", " + names + ",";
        if (have.find(", " + name + ",") != std::string::npos) continue;
        if (!names.empty()) names += ", ";
        names += name;
    }
}


//  FAIR'S FLOOD VELOCITY BELOW 10 % OPEN AREA (DEV.md 4c C329).  The
//  correlation holds for A_h/A_a >= 0.10; below that Perry 9th ed. p. 14-36
//  (restriction 4 under Eq. 14-90) tabulates the correction
//      A_h/A_a   0.10  0.08  0.06
//      factor    1.00  0.90  0.80
//  read linearly between the rows.  At 0.10 and above the factor is exactly
//  1, so every column with that open area is unchanged to the bit; below
//  0.06 the table says nothing and the pass refuses rather than extrapolate.
scalar TrayHydraulics::holeAreaFloodFactor(scalar holeAreaFrac)
{
    if (holeAreaFrac >= 0.10) return 1.0;
    if (holeAreaFrac < 0.06)
        throw std::runtime_error("TrayHydraulics: holeAreaFraction (A_h/A_active) "
            "below 0.06 is outside the open-area correction of Fair's flooding "
            "correlation (Perry 9th ed. p. 14-36 tabulates 0.06-0.10)");
    return 1.0 - 5.0 * (0.10 - holeAreaFrac);
}

TrayHydraulics::Geometry TrayHydraulics::readGeometry(const DictPtr& hyd)
{
    const std::string type = hyd->lookupWordOrDefault("trayType", "sieve");
    if (type == "bubbleCap")
        throw std::runtime_error("TrayHydraulics: `trayType bubbleCap` is refused: a rating needs the cap's "
            "dry drop (riser, reversal, annulus, slot opening), slot seal and hydraulic gradient, and "
            "Perry 9th ed. prints none of them (p. 14-31 refers to Bolles 1956/1963 and Ludwig)");
    if (type == "fixedValve")
        throw std::runtime_error("TrayHydraulics: `trayType fixedValve` is refused: a fixed valve's loss "
            "coefficient is vendor-specific (Perry 9th ed. Eq. 14-103, Summers & van Sinderen 2001, "
            "p. 444, for one maker's valves); only MOVING valves are rated, by Klein (Perry p. 14-42)");
    if (type != "sieve" && type != "valve")
        throw std::runtime_error("TrayHydraulics: `trayType` '" + type + "' is not implemented "
            "(accepted: sieve, valve -- moving valves)");
    const bool valveOk = (type == "valve");
    {
        //  Keys of the other tray type are refused by name, not ignored.
        const char* sieveOnly[] = { "orificeCoefficient", "K2" };
        const char* valveOnly[] = { "deckThickness", "valveThickness", "valveLegs", "valveOrifice",
                                    "valveMaterial", "valveMetalDensity", "numberOfValves",
                                    "openSlotAreaFraction", "aerationFactor" };
        if (valveOk)
            for (const char* k : sieveOnly)
                if (hyd->found(k))
                    throw std::runtime_error(std::string("TrayHydraulics: `") + k + "` is a SIEVE-tray key "
                        "(the discharge-coefficient chart / Eduljee's weep chart) and is refused on `trayType valve`");
        if (!valveOk)
            for (const char* k : valveOnly)
                if (hyd->found(k))
                    throw std::runtime_error(std::string("TrayHydraulics: `") + k + "` belongs to "
                        "`trayType valve`; this is a sieve tray");
    }
    const int passes = static_cast<int>(hyd->lookupScalarOrDefault("passes", 1.0));
    if (passes != 1 && passes != 2)
        throw std::runtime_error("TrayHydraulics: `passes` is 1 or 2 (got " + std::to_string(passes) + ")");

    Geometry geo;
    geo.valve  = valveOk;
    geo.passes = passes;
    if (passes == 2)
    {
        //  C734 S5 (review S2-6): per pass Z is declared, A_a is the tray's total, and the flow
        //  width is the mean of the side and centre weirs (Klemola & Ilme 1996, p. 4581).
        //  C737 S1: each weir length is ONE weir; the downcomer areas are optional here (the
        //  efficiency does not read them) and REQUIRED by the rating.
        geo.flowPathPerPass  = hyd->lookupScalar("flowPathLength",  Dims::length);
        geo.activeAreaTotal  = hyd->lookupScalar("activeArea",      Dims::area);
        geo.sideWeirLength   = hyd->lookupScalar("sideWeirLength",  Dims::length);
        geo.centreWeirLength = hyd->lookupScalar("centreWeirLength", Dims::length);
        geo.sideDowncomerArea   = hyd->lookupScalarOrDefault("sideDowncomerArea",   0.0);
        geo.centreDowncomerArea = hyd->lookupScalarOrDefault("centreDowncomerArea", 0.0);
        if (!(geo.flowPathPerPass > 0.0) || !(geo.activeAreaTotal > 0.0)
            || !(geo.sideWeirLength > 0.0) || !(geo.centreWeirLength > 0.0))
            throw std::runtime_error("TrayHydraulics: `passes 2` needs positive flowPathLength, activeArea, "
                "sideWeirLength and centreWeirLength");
        if (geo.sideDowncomerArea < 0.0 || geo.centreDowncomerArea < 0.0)
            throw std::runtime_error("TrayHydraulics: sideDowncomerArea and centreDowncomerArea are "
                "areas (m2) and cannot be negative");
        if (!(hyd->lookupScalarOrDefault("diameter", 0.0) > 0.0))
            throw std::runtime_error("TrayHydraulics: `passes 2` is RATED at a declared `diameter` "
                "(the layout is in metres); DESIGN of a two-pass tray is not implemented");
    }
    else if (hyd->found("sideDowncomerArea") || hyd->found("centreDowncomerArea"))
        throw std::runtime_error("TrayHydraulics: sideDowncomerArea / centreDowncomerArea belong to "
            "`passes 2`; a single-pass tray's downcomer is `downcomerAreaFraction`");
    geo.downcomerClearance = hyd->lookupScalarOrDefault("downcomerClearance", 0.0);
    if (hyd->found("downcomerClearance") && !(geo.downcomerClearance > 0.0))
        throw std::runtime_error("TrayHydraulics: downcomerClearance must be positive (m)");
    geo.diameter       = hyd->lookupScalarOrDefault("diameter",        0.0);
    geo.traySpacing    = hyd->lookupScalarOrDefault("traySpacing",     0.50);
    geo.weirHeight     = hyd->lookupScalarOrDefault("weirHeight",      0.050);
    geo.holeDiameter   = hyd->lookupScalarOrDefault("holeDiameter",    5.0e-3);
    geo.holeAreaFrac   = hyd->lookupScalarOrDefault("holeAreaFraction",      0.10);
    geo.downcomerFrac  = hyd->lookupScalarOrDefault("downcomerAreaFraction", 0.12);
    geo.weirLengthFrac = hyd->lookupScalarOrDefault("weirLengthFraction",    0.77);
    geo.orificeCoeff   = hyd->lookupScalarOrDefault("orificeCoefficient",    0.84);
    geo.floodFraction  = hyd->lookupScalarOrDefault("floodFraction",   0.80);
    geo.K2             = hyd->lookupScalarOrDefault("K2",              0.0);
    geo.roundTo        = hyd->lookupScalarOrDefault("roundTo",         0.0);
    if (geo.roundTo < 0.0)
        throw std::runtime_error("TrayHydraulics: roundTo must be positive (a diameter step in m)");
    geo.holeDiameterDeclared = hyd->found("holeDiameter");
    geo.holeAreaFracDeclared = hyd->found("holeAreaFraction");
    if (valveOk)
    {
        //  C737 S2a: the moving-valve grammar.  Required keys are asked for by `requireValveRating`.
        geo.deckThickness    = hyd->lookupScalarOrDefault("deckThickness",  0.0);
        geo.valveThickness   = hyd->lookupScalarOrDefault("valveThickness", 0.0);
        geo.aerationFactor   = hyd->lookupScalarOrDefault("aerationFactor", 0.0);
        if (hyd->found("aerationFactor") && !(geo.aerationFactor > 0.0 && geo.aerationFactor <= 1.0))
            throw std::runtime_error("TrayHydraulics: aerationFactor (Klein's beta, Perry Fig. 14-38b upper "
                "curve) must lie in (0, 1]");
        geo.valveLegs        = hyd->lookupWordOrDefault("valveLegs", "");
        geo.numberOfValves   = hyd->lookupScalarOrDefault("numberOfValves", 0.0);
        geo.openSlotAreaFrac = hyd->lookupScalarOrDefault("openSlotAreaFraction", 0.0);
        const std::string orf = hyd->lookupWordOrDefault("valveOrifice", "sharp");
        if (orf != "sharp" && orf != "venturi")
            throw std::runtime_error("TrayHydraulics: valveOrifice '" + orf + "' is sharp or venturi "
                "(Perry p. 14-42)");
        geo.valveVenturi = (orf == "venturi");
        geo.valveOrificeDeclared = hyd->found("valveOrifice");
        if (!geo.valveLegs.empty()) (void) kleinRvw(geo.valveLegs, geo.valveVenturi);
        if (hyd->found("valveMaterial") && hyd->found("valveMetalDensity"))
            throw std::runtime_error("TrayHydraulics: `valveMaterial` and `valveMetalDensity` both name "
                "rho_M: declare one");
        if (hyd->found("valveMaterial"))
        {
            geo.valveMaterial = hyd->lookupWordOrDefault("valveMaterial", "");
            geo.valveMetalDensity = valveMaterialDensity(geo.valveMaterial);
        }
        else
            geo.valveMetalDensity = hyd->lookupScalarOrDefault("valveMetalDensity", 0.0);
        if ((hyd->found("deckThickness") && !(geo.deckThickness > 0.0))
            || (hyd->found("valveThickness") && !(geo.valveThickness > 0.0))
            || (hyd->found("valveMetalDensity") && !(geo.valveMetalDensity > 0.0))
            || (hyd->found("numberOfValves") && !(geo.numberOfValves > 0.0)))
            throw std::runtime_error("TrayHydraulics: deckThickness, valveThickness, valveMetalDensity and "
                "numberOfValves must be positive");
        if (hyd->found("openSlotAreaFraction") && !(geo.openSlotAreaFrac > 0.0 && geo.openSlotAreaFrac < 1.0))
            throw std::runtime_error("TrayHydraulics: openSlotAreaFraction (A_SO/A_a) must lie in (0, 1)");
        //  THE HOLE AREA FROM THE VALVE COUNT, BEFORE Pass 1 reads it for the open-area factor.
        //  A_a is the declared active area (passes 2) or the layout's at the declared diameter.
        if (geo.numberOfValves > 0.0)
        {
            if (!geo.holeDiameterDeclared)
                throw std::runtime_error("TrayHydraulics: `numberOfValves` needs `holeDiameter` (the valve "
                    "orifice, m): the hole area is N pi d^2/4");
            scalar Aa = geo.activeAreaTotal;
            if (passes == 1)
            {
                if (!(geo.diameter > 0.0))
                    throw std::runtime_error("TrayHydraulics: `numberOfValves` on a DESIGN tray (no "
                        "`diameter`) is not implemented: the active area is not known until the diameter "
                        "is; declare `holeAreaFraction` instead (the valve count is then derived)");
                Aa = layout(geo, geo.diameter).Aa;       // the one home of the areas
            }
            const scalar Ah = geo.numberOfValves * 0.25 * constant::pi
                            * geo.holeDiameter * geo.holeDiameter;
            const scalar frac = Ah / Aa;
            if (geo.holeAreaFracDeclared
                && std::fabs(geo.holeAreaFrac - frac) > 0.005 * frac)
                throw std::runtime_error("TrayHydraulics: `numberOfValves` and `holeAreaFraction` disagree "
                    "(N pi d^2/4 / A_a = " + std::to_string(frac) + " vs " + std::to_string(geo.holeAreaFrac)
                    + ", tolerance 0.5 %): declare one");
            geo.holeAreaFrac = frac;
        }
    }
    for (const char* k : { "traySpacing", "weirHeight", "holeDiameter", "holeAreaFraction",
                           "downcomerAreaFraction", "weirLengthFraction",
                           "orificeCoefficient", "floodFraction" })
        if (!hyd->found(k))
        {
            if (std::string(k) == "holeAreaFraction" && geo.numberOfValves > 0.0) continue;   // derived
            if (std::string(k) == "orificeCoefficient" && valveOk) continue;                  // not a valve key
            geo.assumed += std::string(geo.assumed.empty() ? "" : ", ") + k;
        }
    {
        const std::string dpm = hyd->lookupWordOrDefault("pressureDropModel", valveOk ? "Klein" : "Sinnott");
        if (valveOk && dpm != "Klein")
            throw std::runtime_error("TrayHydraulics: pressureDropModel '" + dpm + "' is a SIEVE-tray route "
                "(Sinnott's h_d, Bolles-Fair's sieve aeration factor 14-107); a valve tray is rated by Klein only");
        if (!valveOk && dpm != "Sinnott" && dpm != "BollesFair")
            throw std::runtime_error("TrayHydraulics: pressureDropModel '" + dpm
                + "' is not implemented.  Accepted: Sinnott (the default), BollesFair");
        geo.bollesFair = (dpm == "BollesFair");
    }

    if (geo.downcomerFrac <= 0.0 || geo.downcomerFrac >= 0.4)
        throw std::runtime_error("TrayHydraulics: downcomerAreaFraction must lie in (0, 0.4)");
    if (geo.holeAreaFrac <= 0.0 || geo.holeAreaFrac >= 0.25)
        throw std::runtime_error("TrayHydraulics: holeAreaFraction (A_h/A_active) must lie "
            "in (0, 0.25) -- above ~15 % the tray weeps at any sensible turndown");
    if (geo.floodFraction <= 0.0 || geo.floodFraction > 1.0)
        throw std::runtime_error("TrayHydraulics: floodFraction must lie in (0, 1]");
    return geo;
}


TrayHydraulics::Result TrayHydraulics::evaluate(const ThermoPackage&        thermo,
                                                scalar                      P,
                                                const std::vector<scalar>&  T,
                                                const std::vector<sVector>& x,
                                                const std::vector<sVector>& y,
                                                const std::vector<scalar>&  V,
                                                const std::vector<scalar>&  L,
                                                const Geometry&             geo,
                                                std::size_t                 feedStage,
                         const TwoLiquids*            split)
{
    const std::size_t N = T.size(), n = thermo.n();
    Result res;
    res.designed = (geo.diameter <= 0.0);
    if (N < 3) return res;                      // no trays between the ends
    if (geo.valve) requireValveRating(geo);
    if (geo.passes > 1)
    {
        if (!(geo.sideDowncomerArea > 0.0) || !(geo.centreDowncomerArea > 0.0))
            throw std::runtime_error("TrayHydraulics: rating a `passes 2` tray needs `sideDowncomerArea` "
                "(the SUM of the two side downcomers, m2) and `centreDowncomerArea` (the one centre "
                "downcomer, m2) -- the downcomer backup and the net flooding area read them");
        const scalar AT = 0.25 * constant::pi * geo.diameter * geo.diameter;
        if (geo.activeAreaTotal + geo.sideDowncomerArea + geo.centreDowncomerArea > 1.02 * AT)
            throw std::runtime_error("TrayHydraulics: active + side + centre downcomer areas exceed the "
                "tower cross-section by more than 2 % -- the layout cannot fit in the declared diameter");
    }

    //  C574: is stage j held as two liquids, with a usable lever fraction?
    const auto splitOn = [&](std::size_t j)
    {
        return split && j < split->in.size() && split->in[j]
            && split->xI[j].size() == n && split->xII[j].size() == n
            && split->beta[j] > 0.0 && split->beta[j] < 1.0;
    };

    const scalar TS_mm = geo.traySpacing * 1000.0;
    const scalar dh_mm = geo.holeDiameter * 1000.0;
    const scalar hw_mm = geo.weirHeight   * 1000.0;

    // ---- Pass 1: the physical state of every tray, and its flood velocity ----
    //  The diameter is not needed here.  What is needed is the phase densities,
    //  the surface tension and the mass traffic -- from which the flow parameter,
    //  Fair's capacity parameter, and the flooding velocity follow.
    // A stage with no vapour traffic is not a tray -- that is how a total
    // condenser identifies itself, whichever index the solver gave it.  The
    // last stage is the reboiler: also not a tray.
    for (std::size_t j = 0; j + 1 < N; ++j)
    {
        Stage s;
        s.index = j + 1;

        scalar MW_V = 0.0, MW_L = 0.0;
        for (std::size_t i = 0; i < n; ++i)
        {
            MW_V += y[j][i] * thermo.comp(i).MW();
            MW_L += x[j][i] * thermo.comp(i).MW();
        }
        const scalar mV = V[j] * MW_V;                 // kg/s   (kmol/s . kg/kmol)
        const scalar mL = L[j] * MW_L;                 // kg/s
        if (mV <= 0.0) continue;

        try
        {
            s.rhoV = thermo.density(T[j], P, y[j], DensityPhase::Vapour);
            if (splitOn(j))
            {
                //  C574: two layers, each priced at its own composition;
                //  the tray's density is their total mass over their total
                //  volume.
                const scalar b = split->beta[j];
                scalar MI = 0.0, MII = 0.0;
                for (std::size_t i = 0; i < n; ++i)
                {
                    MI  += split->xI[j][i]  * thermo.comp(i).MW();
                    MII += split->xII[j][i] * thermo.comp(i).MW();
                }
                const LiquidDensity lI  = liquidDensity(thermo, T[j], P, split->xI[j]);
                const LiquidDensity lII = liquidDensity(thermo, T[j], P, split->xII[j]);
                const scalar mass = (1.0 - b) * MI + b * MII;
                const scalar vol  = (1.0 - b) * MI / lI.rho + b * MII / lII.rho;
                s.rhoL = mass / vol;
                noteDropped(lI,  res.liquidDensityDropped, res.liquidDensityDroppedMax);
                noteDropped(lII, res.liquidDensityDropped, res.liquidDensityDroppedMax);
                if (res.twoLiquidTrays++ == 0) res.twoLiquidFirst = j + 1;
                res.twoLiquidLast = j + 1;
            }
            else
            {
            const LiquidDensity lq = liquidDensity(thermo, T[j], P, x[j]);
            s.rhoL = lq.rho;
            noteDropped(lq, res.liquidDensityDropped, res.liquidDensityDroppedMax);
            }
        }
        catch (const std::exception& e)
        {
            rethrowHardRefusal();   // C398 TG-01: a hard refusal is never a number
            throw std::runtime_error(std::string("TrayHydraulics: a tray needs both phase "
                "densities and the package cannot supply them -- ") + e.what());
        }
        //  Written so that a NaN FAILS it: `NaN <= x` is false, and the old
        //  form of this test let a NaN liquid density through to every head.
        if (!(s.rhoV > 0.0) || !(s.rhoL > s.rhoV) || !std::isfinite(s.rhoL)
            || !std::isfinite(s.rhoV))
        {
            std::ostringstream o;
            o << "TrayHydraulics: non-physical phase densities on stage "
              << s.index << " (rho_L = " << s.rhoL << ", rho_V = " << s.rhoV
              << " kg/m3) -- the tray cannot be rated";
            throw std::runtime_error(o.str());
        }

        //  THE PACKAGE'S SURFACE TENSION, the one the computed efficiency takes
        //  too: one surface tension per tray per run (C398 A4; a `sigma` typed
        //  in this block is refused, ColumnTypedProperties.H).
        if (thermo.hasSurfaceTension())
        {
            if (splitOn(j))
            {
                //  C574: the lower of the two layers' surface tensions.
                const LiquidDensity sI  = surfaceTension(thermo, T[j], 0.0, split->xI[j]);
                const LiquidDensity sII = surfaceTension(thermo, T[j], 0.0, split->xII[j]);
                const LiquidDensity& st = (sI.rho <= sII.rho) ? sI : sII;
                s.sigma = st.rho;
                s.sigmaUnpriced = std::max(sI.droppedFraction, sII.droppedFraction);
                noteDropped(sI,  res.surfaceTensionDropped, res.surfaceTensionDroppedMax);
                noteDropped(sII, res.surfaceTensionDropped, res.surfaceTensionDroppedMax);
            }
            else
            {
            const LiquidDensity st = surfaceTension(thermo, T[j], 0.0, x[j]);
            s.sigma = st.rho;
            s.sigmaUnpriced = st.droppedFraction;
            noteDropped(st, res.surfaceTensionDropped, res.surfaceTensionDroppedMax);
            }
        }
        else
            throw std::runtime_error("TrayHydraulics: the flooding correlation needs the "
                "surface tension.  Add `transport { interface { surfaceTension { model"
                " tauPower; } } }` (water, alcohols: NOT BrockBird) to the property dictionary -- it will not be guessed,"
                " and a column block does not carry a property (C398 A4)");

        //  Perry 9th p. 14-36: for multipass trays L/G is divided by the number of passes
        //  (Kister 1992 Example 6.1 p. 347-348: "L (per pass)").  `passes 1` divides by 1.0, exact.
        s.F_LV  = floodParameter(mL, mV, s.rhoL, s.rhoV, geo.passes);
        if (s.F_LV < 0.03) res.lowFlowParam = true;

        s.C_SB   = cSB_fair(TS_mm, s.F_LV);
        const scalar sig_dyn = s.sigma * 1000.0;       // N/m -> dyn/cm
        s.uFlood = s.C_SB * std::pow(sig_dyn / 20.0, 0.2)
                          * std::sqrt((s.rhoL - s.rhoV) / s.rhoV)
                          * holeAreaFloodFactor((geo.valve && geo.openSlotAreaFrac > 0.0)
                                                    ? geo.openSlotAreaFrac : geo.holeAreaFrac);

        const scalar Qv = mV / s.rhoV;                 // m^3/s
        // Net area = tower area less ONE downcomer.  Invert for the diameter that
        // would put this tray exactly at `floodFraction` of its flood velocity.
        const scalar Anet = Qv / (geo.floodFraction * s.uFlood);
        const scalar At   = Anet / netFraction(geo);
        s.diameterRequired = std::sqrt(4.0 * At / constant::pi);

        requireFinite(s.sigma,            "the surface tension", s);
        requireFinite(s.F_LV,             "the flow parameter F_LV", s);
        requireFinite(s.C_SB,             "Fair's capacity parameter C_SB", s);
        requireFinite(s.uFlood,           "the flooding velocity", s);
        requireFinite(s.diameterRequired, "the required diameter", s);

        res.stages.push_back(s);
    }
    if (res.stages.empty()) return res;

    // The column is as wide as its widest tray needs it to be.
    res.diameter = geo.diameter;
    if (res.designed)
        for (const auto& s : res.stages)
            res.diameter = std::max(res.diameter, s.diameterRequired);
    //  E47: the standard-size step.  The computed diameter is kept; the trays
    //  are rated (pass 2) at the rounded one.
    if (res.designed && geo.roundTo > 0.0 && res.diameter > 0.0
        && std::isfinite(res.diameter))
    {
        res.diameterComputed = res.diameter;
        res.diameter = std::ceil(res.diameter / geo.roundTo - 1e-9) * geo.roundTo;
        res.diameterRounded = res.diameter;
    }
    //  THE TRUE CAUSE, when there is no diameter to build on.  Every tray's
    //  requirement is finite by now, so this fires only on a column whose
    //  traffic asks for none -- and it says so, rather than letting a zero
    //  diameter reach the active-area test below and be reported as a
    //  geometry the author never declared.
    if (!(res.diameter > 0.0) || !std::isfinite(res.diameter))
        throw std::runtime_error("TrayHydraulics: the column has no positive"
            " finite diameter to rate (" + std::string(res.designed
                ? "DESIGN mode: no tray required one"
                : "RATING mode: the declared `diameter` is not positive")
            + ") -- the tray heads cannot be evaluated");

    //  THE SAME RULE, APPLIED TO EACH SECTION.  `diameterRequired` is
    //  computed for every tray above whether the pass is designing or rating,
    //  so the two section diameters are available in BOTH modes: in rating
    //  mode they say what each section would have needed, beside the diameter
    //  the author gave.
    //
    //  The rule lives HERE, once, rather than being re-applied by whoever
    //  wants a section maximum: "the widest tray sets it" is one sentence and
    //  it is this class's.
    res.feedStage = feedStage;
    if (feedStage > 0)
        for (const auto& s : res.stages)
        {
            scalar& sect = (s.index < feedStage) ? res.diameterRectifying
                                                 : res.diameterStripping;
            sect = std::max(sect, s.diameterRequired);
        }

    // ---- Pass 2: with a diameter, every head follows --------------------
    const scalar D    = res.diameter;
    const Layout lay  = layout(geo, D);      // the ONE home of the areas (C737 S1)
    const scalar Anet = lay.Anet;
    const scalar Aa   = lay.Aa;
    const scalar Ah   = lay.Ah;
    const scalar lw   = lay.lw;
    const scalar Ad   = lay.Ad;
    // Sinnott's default: the apron clears the tray floor 10 mm below the weir (or `downcomerClearance`).
    const scalar hap  = lay.hap;
    const scalar Aap  = hap * lw;
    const scalar Am   = std::min(Aap, Ad);
    const scalar hbMax_mm = 0.5 * (geo.traySpacing + geo.weirHeight) * 1000.0;

    if (Aa <= 0.0)
        throw std::runtime_error("TrayHydraulics: two downcomers leave no active area "
            "(downcomerAreaFraction >= 0.5 of the tower)");

    res.weepChecked = (geo.K2 > 0.0);

    for (auto& s : res.stages)
    {
        const std::size_t j = s.index - 1;
        scalar MW_V = 0.0, MW_L = 0.0;
        for (std::size_t i = 0; i < n; ++i)
        {
            MW_V += y[j][i] * thermo.comp(i).MW();
            MW_L += x[j][i] * thermo.comp(i).MW();
        }
        const scalar mV = V[j] * MW_V, mL = L[j] * MW_L;
        const scalar Qv = mV / s.rhoV;

        s.uVapour       = Qv / Anet;
        s.floodApproach = s.uVapour / s.uFlood;

        // Dry-tray head: the orifice equation, in mm of clear liquid.
        s.u_h = Qv / Ah;
        s.h_d = 51.0 * std::pow(s.u_h / geo.orificeCoeff, 2.0) * (s.rhoV / s.rhoL);

        if (geo.valve)
        {
            //  C737 S2a/S2b: a MOVING-valve tray's dry head is Klein's (Perry 14-101, 14-104, 14-105), in
            //  three regimes; its wet head, backup and stage dP follow below when beta is declared.
            const ValveDry vd = kleinDry(geo, s.rhoV, s.rhoL, s.u_h);
            s.h_d = vd.h_d;  s.valveRegime = vd.regime;  s.uOverCBP = vd.uOverCBP;
            s.U_CBP = vd.U_CBP;  s.U_OBP = vd.U_OBP;
            s.F_va = (Qv / Aa) * std::sqrt(s.rhoV) * fFactorToChart;   // active-area velocity (Klein's chart basis)
            requireFinite(s.h_d, "the valve dry head h_d", s);
            if (vd.regime == 0)      ++res.valvesClosedStages;
            else if (vd.regime == 1) ++res.valvesPartlyOpenStages;
            else                     ++res.valvesFullyOpenStages;
            if (res.U_CBPmin == 0.0 || vd.U_CBP < res.U_CBPmin) res.U_CBPmin = vd.U_CBP;
            //  C764: the closing point as a gas factor.  U_CBP ~ 1/sqrt(rho_V), so U_CBP sqrt(rho_V) =
            //  sqrt(C_vw t_u R_vw rho_M / K_C) is the same on every tray (Pa^0.5, SI); on the active area it
            //  scales with A_h/A_a.
            s.F_CBP = vd.U_CBP * std::sqrt(s.rhoV);
            s.F_CBPactive = s.F_CBP * Ah / Aa;
            if (res.uOverCBPmin == 0.0 || vd.uOverCBP < res.uOverCBPmin) res.uOverCBPmin = vd.uOverCBP;
            if (res.FvaMax == 0.0) res.FvaMin = res.FvaMax = s.F_va;
            res.FvaMin = std::min(res.FvaMin, s.F_va);
            res.FvaMax = std::max(res.FvaMax, s.F_va);
            if (s.F_va < 0.4) ++res.FvaBelow04;
            if (s.floodApproach > res.floodApproachMax)
            {
                res.floodApproachMax = s.floodApproach;
                res.floodStage       = s.index;
            }
            res.floodApproachMean += s.floodApproach / static_cast<scalar>(res.stages.size());
            //  Without `aerationFactor` the wet head, the stage dP and the downcomer backup are NOT
            //  COMPUTED (never a zero): the dry head and the regime above are the whole answer.
            if (!(geo.aerationFactor > 0.0)) continue;
            res.wetComputed = true;
        }

        //  The tray's heads over ONE kind of outlet weir `lwK` carrying `mLw` kg/s (the whole liquid
        //  of a single-pass tray; q/2 over each weir of a two-pass tray).  Crest over the weir
        //  (Francis), and the residual head that stands in for aeration in this lineage -- or,
        //  on the Bolles-Fair route, Perry's crest and aeration factor.
        struct Heads { scalar h_ow, h_r, h_t, beta; };
        const auto heads = [&](scalar mLw, scalar lwK)
        {
            Heads h;
            h.h_ow = TrayHydraulics::crestSinnott(mLw, s.rhoL, lwK);
            h.h_r  = 12.5e3 / s.rhoL;
            h.h_t  = s.h_d + hw_mm + h.h_ow + h.h_r;
            h.beta = 0.0;
            if (geo.valve)
            {
                //  Perry 9th p. 14-42: h_t = h_d + beta h_ds (14-106), h_ds = h_w + h_ow (14-108, the
                //  gradient dropped as the text allows), h_ow = 664 (Q/L_w)^(2/3) (14-109), beta DECLARED
                //  (Klein's curve, Fig. 14-38b).  No residual head: aeration replaces it.
                const scalar QperLw = (mLw > 0.0) ? mLw / (s.rhoL * lwK) : 0.0;   // m2/s
                h.h_ow = (QperLw > 0.0) ? 664.0 * std::pow(QperLw, 2.0 / 3.0) : 0.0;
                h.beta = geo.aerationFactor;
                h.h_r  = 0.0;
                h.h_t  = s.h_d + h.beta * (hw_mm + h.h_ow);
            }
            else if (geo.bollesFair)
            {
                //  Perry 9th ed. p. 14-41/42: h_t = h_d + beta h_ds (14-100,
                //  14-106), h_ds = h_w + h_ow (14-108, gradient dropped as the
                //  text allows), h_ow = 664 (Q/L_w)^(2/3) (14-109), and the sieve
                //  aeration factor beta = 0.0825 ln(Q/L_w) - 0.269 ln F_h + 1.679
                //  (14-107), F_h the hole F-factor.  h_d stays the orifice
                //  equation above (Perry 14-101 with K = 50.8/C_v^2 is the same
                //  form).  No residual head: aeration replaces it.
                const scalar QperLw = (mLw > 0.0) ? mLw / (s.rhoL * lwK) : 0.0;  // m2/s
                if (!(QperLw > 0.0))
                    throw std::runtime_error("TrayHydraulics: the Bolles-Fair route"
                        " needs a liquid load on the weir");
                const scalar Fh = s.u_h * std::sqrt(s.rhoV);
                h.h_ow = 664.0 * std::pow(QperLw, 2.0 / 3.0);
                h.beta = 0.0825 * std::log(QperLw) - 0.269 * std::log(Fh) + 1.679;
                h.h_r  = 0.0;
                h.h_t  = s.h_d + h.beta * (hw_mm + h.h_ow);
            }
            return h;
        };
        if (!lay.twoPass)
        {
            const Heads h = heads(mL, lw);
            s.h_ow = h.h_ow;  s.h_r = h.h_r;  s.h_t = h.h_t;  s.beta = h.beta;
            if (geo.valve) s.h_wet = h.beta * (hw_mm + h.h_ow);
            s.dP   = (s.h_t / 1000.0) * s.rhoL * g_acc;     // Pa

            // Downcomer: the liquid backs up until it can push through the apron gap.
            s.h_dc = TrayHydraulics::apronLoss(mL, s.rhoL, Am);
            s.h_b  = hw_mm + s.h_ow + s.h_t + s.h_dc;
            s.h_bMax = hbMax_mm;
            s.downcomerFloods = (s.h_b > hbMax_mm);
            s.tResidence = (mL > 0.0) ? Ad * (s.h_b / 1000.0) * s.rhoL / mL : 0.0;
        }
        else
        {
            //  TWO PASSES (C737 S1; Kister 1992 Example 6.1 pp. 337-352).  Two tray kinds alternate:
            //  C-S (inlet at the centre, outlet over the two SIDE weirs) and S-C (inlet at the sides,
            //  outlet over the two CENTRE weirs).  Every outlet weir and apron carries q/2.
            const Heads hCS = heads(0.5 * mL, lay.lwSide);
            const Heads hSC = heads(0.5 * mL, lay.lwCentre);
            s.h_tCS = hCS.h_t;  s.h_tSC = hSC.h_t;
            //  Column dP: the trays alternate, so each stage carries the MEAN of the two kinds;
            //  flood, backup and residence take the worse (review S2-3).
            s.h_ow = 0.5 * (hCS.h_ow + hSC.h_ow);
            s.h_r  = 0.5 * (hCS.h_r + hSC.h_r);
            s.h_t  = 0.5 * (hCS.h_t + hSC.h_t);
            s.beta = 0.5 * (hCS.beta + hSC.beta);
            if (geo.valve) s.h_wet = 0.5 * (hCS.beta * (hw_mm + hCS.h_ow) + hSC.beta * (hw_mm + hSC.h_ow));
            s.dP   = (s.h_t / 1000.0) * s.rhoL * g_acc;     // Pa
            //  Apron loss: q/2 under each apron; the clearance area of a downcomer kind is
            //  2 h_ap l (centre: two aprons) or its own area, whichever is smaller (one apron on each
            //  of the two side downcomers).  I5: equal kinds reduce to a single-pass tray at L/2.
            s.hda_side   = TrayHydraulics::apronLoss(mL, s.rhoL, std::min(2.0 * hap * lay.lwSide,   lay.AdSide));
            s.hda_centre = TrayHydraulics::apronLoss(mL, s.rhoL, std::min(2.0 * hap * lay.lwCentre, lay.AdCentre));
            const Backup bk = TrayHydraulics::pairedBackup(hCS.h_t, hw_mm + hCS.h_ow,
                                                           hSC.h_t, hw_mm + hSC.h_ow,
                                                           s.hda_side, s.hda_centre);
            s.hb_side = bk.side;  s.hb_centre = bk.centre;
            s.governsCentre = (bk.centre > bk.side);
            s.h_b  = std::max(bk.side, bk.centre);
            s.h_dc = s.governsCentre ? s.hda_centre : s.hda_side;
            s.h_bMax = hbMax_mm;
            s.downcomerFloods = (s.h_b > hbMax_mm);
            //  Residence: A h_b rho / m_L per downcomer kind (side: two downcomers of half the area
            //  and q/2 each, the same ratio); the worse (shorter) is kept.
            s.tRes_side   = (mL > 0.0) ? lay.AdSide   * (bk.side   / 1000.0) * s.rhoL / mL : 0.0;
            s.tRes_centre = (mL > 0.0) ? lay.AdCentre * (bk.centre / 1000.0) * s.rhoL / mL : 0.0;
            s.tResidence  = std::min(s.tRes_side, s.tRes_centre);
        }

        if (res.weepChecked)
        {
            s.u_hMin = (geo.K2 - 0.90 * (25.4 - dh_mm)) / std::sqrt(s.rhoV);
            s.weeps  = (s.u_h < s.u_hMin);
        }

        requireFinite(s.uVapour,       "the vapour velocity", s);
        requireFinite(s.floodApproach, "the approach to flood", s);
        requireFinite(s.u_h,           "the hole velocity", s);
        requireFinite(s.h_d,           "the dry-tray head h_d", s);
        requireFinite(s.h_ow,          "the weir crest h_ow", s);
        requireFinite(s.h_r,           "the residual head h_r", s);
        requireFinite(s.h_t,           "the total tray head h_t", s);
        requireFinite(s.dP,            "the tray pressure drop", s);
        requireFinite(s.h_dc,          "the apron loss h_dc", s);
        requireFinite(s.h_b,           "the downcomer backup h_b", s);
        requireFinite(s.tResidence,    "the downcomer residence time", s);
        requireFinite(s.u_hMin,        "the weep-point hole velocity", s);

        res.dPColumn += s.dP;
        if (s.floodApproach > res.floodApproachMax)
        {
            res.floodApproachMax = s.floodApproach;
            res.floodStage       = s.index;
        }
        res.backupMax = std::max(res.backupMax, s.h_b);
        if (s.weeps) ++res.nWeeping;
        if (s.downcomerFloods) ++res.nDcFlood;
    }

    return res;
}


static bool isAssumed(const TrayHydraulics::Geometry& g, const std::string& key)
{
    return (", " + g.assumed + ", ").find(", " + key + ", ") != std::string::npos;
}

void TrayHydraulics::report(const Result& r, const Geometry& geo, int verbosity)
{
    if (verbosity < 2 || r.stages.empty()) return;

    if (geo.valve)
    {
        //  C737 S2a/S2b: the valve tray's report (dry head, regime, wet head when beta is declared).
        const ValveDry v0 = kleinDry(geo, r.stages.front().rhoV, r.stages.front().rhoL, r.stages.front().u_h);
        std::cout << "\n  --- Tray hydraulics (valve" << (geo.passes > 1 ? ", two-pass" : "")
                  << "; Klein, Perry 9th ed. p. 14-42, Eqs 14-101, 14-104..14-109) ---\n"
                  << std::fixed << std::setprecision(3)
                  << "  moving " << (geo.valveVenturi ? "venturi" : "sharp-orifice") << " valves"
                  << (geo.valveOrificeDeclared ? "" : " (valveOrifice ASSUMED sharp, Perry p. 14-33)")
                  << ", " << geo.valveLegs << " (R_vw " << v0.R_vw << "), t_u " << geo.valveThickness * 1000.0
                  << " mm, rho_M " << std::setprecision(0) << v0.rhoM << std::setprecision(3)
                  << " kg/m3, orifice " << geo.holeDiameter * 1000.0 << " mm at "
                  << geo.holeAreaFrac * 100.0 << " % of the active area"
                  << (geo.numberOfValves > 0.0 ? " (derived from numberOfValves)" : "") << "\n"
                  << "  K_C " << std::setprecision(1) << v0.K_C << ", K_O " << v0.K_O << " s2 mm/m2, C_vw "
                  << std::setprecision(2) << kleinCvw << "; hole velocity on the TOTAL hole area\n"
                  << "  trays: " << r.valvesClosedStages << " all closed, " << r.valvesPartlyOpenStages
                  << " partly open (plateau), " << r.valvesFullyOpenStages << " fully open; smallest U_CBP "
                  << std::setprecision(3) << r.U_CBPmin << " m/s\n";
        if (!geo.valveVenturi && deckOutsideKisterRange(geo.deckThickness * 1000.0))
            std::cout << "  deck thickness " << geo.deckThickness * 1000.0 << " mm is outside Kister's K_O table (1.88 to 3.40 mm,"
                         " 14 to 10 gauge): K_O is the 1/sqrt(t_t) law EXTRAPOLATED (Kister Eq. 6.45)\n";
        std::cout << "  Fair's flood reads A_h/A_a = "
                  << (geo.openSlotAreaFrac > 0.0 ? geo.openSlotAreaFrac : geo.holeAreaFrac)
                  << (geo.openSlotAreaFrac > 0.0 ? " (the declared open-slot area, A_SO/A_a)"
                       : " (the HOLE-area fraction: not conservative when the open-slot fraction is 0.06-0.10"
                         " and the hole fraction >= 0.10; declare openSlotAreaFraction)") << "\n"
                  << "  Fair's flood with F_LV per pass (Perry p. 14-36); no system factor (restriction 1: non-foaming)\n";
        if (geo.passes > 1)
        {
            const Layout lay = layout(geo, r.diameter);
            std::cout << std::setprecision(3)
                      << "  TWO PASSES: every outlet weir and apron carries q/2; side weir " << lay.lwSide
                      << " m, centre weir " << lay.lwCentre << " m, side downcomers (sum of two) " << lay.AdSide
                      << " m2, centre " << lay.AdCentre << " m2, active " << lay.Aa
                      << " m2; backup pairs the tray above with the tray below; the stage dP is the MEAN of"
                         " the two tray kinds, flood and backup the WORSE\n";
        }
        std::cout << std::setprecision(2)
                  << "  F_va (u_a sqrt(rho_V), u_a on the ACTIVE area; chart units ft/s (lb/ft3)^0.5): " << r.FvaMin << " to " << r.FvaMax
                  << " over " << r.stages.size() << " trays\n";
        if (!r.wetComputed)
            std::cout << "  wet head, stage pressure drop and downcomer backup: NOT COMPUTED -- declare `aerationFactor`"
                         " (Klein's beta, Perry Fig. 14-38b p. 14-43).  Read the UPPER (beta) curve at the F_va range"
                         " above, NOT the froth-density (phi) curve below it: phi sits near 0.2-0.3 and would halve the"
                         " wet head.  No pressure-drop or downcomer-backup KPI is published\n";
        else
        {
            std::cout << "  wet head h_t = h_d + beta (h_w + h_ow), beta = " << geo.aerationFactor
                      << " DECLARED (Klein's UPPER curve, Perry Fig. 14-38b; one value for the column, flat at about"
                         " 0.68 / 0.61 / 0.57 for F_va 0.5 / 1.0 / 2.5); h_ow = 664 (Q/L_w)^(2/3) (Perry 14-109)\n";
            if (r.FvaBelow04 > 0)
                std::cout << "  WARNING: " << r.FvaBelow04 << " tray(s) have F_va below 0.4, where Klein's beta curve"
                             " rises steeply: one column-wide beta is not safe there; read the beta curve (not the"
                             " froth-density curve, Perry Fig. 14-38b) at each F_va\n";
        }
        {
            const auto& s0 = r.stages.front();
            std::cout << "  closing point (Klein 14-104): all valves closed below U_CBP = F_CBP / sqrt(rho_V), F_CBP = "
                      << std::setprecision(3) << s0.F_CBP << " Pa^0.5 on the hole area (" << s0.F_CBPactive
                      << " Pa^0.5 on the active area, Brahem's Fa basis); smallest u_h/U_CBP " << r.uOverCBPmin << "\n";
            for (const auto& s : r.stages)
                if (s.valveRegime == 0)
                    std::cout << "  ADVISORY stage " << s.index << ": all valves closed (u_h/U_CBP " << std::setprecision(3)
                              << s.uOverCBP << "): the tray drains through the leg gap; efficiency falls.  Legal, but poor"
                                 " -- raise the gas load, or use fewer or lighter valves\n";
            std::cout << "  fixed valves (weep like a sieve tray) are NOT rated here: `trayType fixedValve` is refused by name\n";
        }
        std::cout << "  weeping NOT CHECKED by a correlation (no valve weep correlation).  Reported instead: " << r.valvesClosedStages
                  << " tray(s) below the closed balance point (u_h <= U_CBP).  Bolles (Perry p. 14-45): in a well-designed"
                     " valve tray the weep point is below the gas load at which the valves open; a tray above its CBP"
                     " is clear of weeping only if the tray is well designed in that sense (valve count and weight),"
                     " which this pass does not check\n"
                  << "  flood: worst " << std::setprecision(1) << r.floodApproachMax * 100.0 << " % of flood on stage "
                  << r.floodStage << ", mean " << r.floodApproachMean * 100.0
                  << " % -- Fair's approach on the NET area (A_T - largest downcomer), the mean over the trays; a"
                     " published column figure may be a different definition (e.g. a vendor's active-area F-factor"
                     " approach)\n";
        if (r.wetComputed)
            std::cout << std::setprecision(2) << "  column dP = " << r.dPColumn / 1000.0 << " kPa, max downcomer backup "
                      << std::setprecision(1) << r.backupMax << " mm (limit " << r.stages.front().h_bMax
                      << " mm = 0.5 (TS + h_w)), " << r.nDcFlood << " tray(s) above it\n";
        if (r.floodApproachMax >= 1.0)
            std::cout << "  WARNING: stage " << r.floodStage << " is AT OR ABOVE its flooding velocity\n";
        if (verbosity >= 3)
        {
            std::cout << "\n  stage regime  u_h/U_CBP    h_d    h_wet   F_va   %flood      dP     h_b\n"
                         "        (0 closed, 1 plateau, 2 open)  (mm)   (mm)                  (Pa)    (mm)\n";
            for (const auto& s : r.stages)
            {
                std::cout << "  " << std::setw(5) << s.index << std::setw(5) << s.valveRegime
                          << std::setprecision(3) << std::setw(11) << s.uOverCBP
                          << std::setprecision(1) << std::setw(9) << s.h_d;
                if (r.wetComputed)
                    std::cout << std::setw(8) << s.h_wet;
                else
                    std::cout << std::setw(8) << "n/c";
                std::cout << std::setprecision(2) << std::setw(8) << s.F_va
                          << std::setprecision(1) << std::setw(9) << s.floodApproach * 100.0;
                if (r.wetComputed)
                    std::cout << std::setprecision(0) << std::setw(10) << s.dP
                              << std::setprecision(1) << std::setw(8) << s.h_b;
                else
                    std::cout << std::setw(10) << "n/c" << std::setw(8) << "n/c";
                std::cout << "\n";
            }
        }
        std::cout << "\n";
        return;
    }

    std::cout << "\n  --- Sieve-tray hydraulics ("
              << (r.designed ? "DESIGN: the diameter is the result"
                             : "RATING: the diameter is given") << ") ---\n"
              << std::fixed << std::setprecision(3)
              << "  D = " << r.diameter << " m    tray spacing " << geo.traySpacing
              << " m    weir " << geo.weirHeight * 1000.0 << " mm    holes "
              << geo.holeDiameter * 1000.0 << " mm at " << geo.holeAreaFrac * 100.0
              << " % of the active area\n"
              << "  C_o = " << geo.orificeCoeff
              << (isAssumed(geo, "orificeCoefficient")
                    ? "  (assumed (default) -- the Liebson chart value for A_h/A_p ~ 0.1 and t/d_h ~ 0.5; declare `orificeCoefficient` to change it)\n"
                    : "  (declared)\n");
    if (!geo.assumed.empty())
        std::cout << "  geometry ASSUMED (default, not declared in hydraulics {}): "
                  << geo.assumed << "  (every other geometry key is declared in the block)\n";
    if (r.diameterRounded > 0.0)
        std::cout << "  diameter: computed " << r.diameterComputed << " m -> ROUNDED UP to "
                  << r.diameterRounded << " m (roundTo " << geo.roundTo
                  << " m); every tray below is RATED at the rounded diameter\n";
    else if (geo.roundTo > 0.0)
        std::cout << "  roundTo ignored: the diameter is given (RATING)\n";
    std::cout << "  entrainment NOT checked (no entrainment / Fair-correlation check in this"
                 " pass; `efficiency { entrainment ...; }` is a separate block)\n";
    if (geo.passes > 1)
    {
        const Layout lay = layout(geo, r.diameter);
        std::cout << "  TWO PASSES (Perry 9th ed. p. 14-36; Kister 1992 pp. 337-352): F_LV per pass (L/2); every"
                     " outlet weir and apron carries q/2; side weir " << lay.lwSide << " m, centre weir "
                  << lay.lwCentre << " m, side downcomers (sum of two) " << lay.AdSide << " m2, centre "
                  << lay.AdCentre << " m2, active " << lay.Aa << " m2; downcomer backup PAIRS the tray above with"
                     " the tray below (side: h_t(C-S) + h_c(S-C) + apron; centre: h_t(S-C) + h_c(C-S) + apron);"
                     " the stage dP is the MEAN of the two tray kinds, flood, backup and residence the WORSE\n"
                  << "  section diameters (D_req) are what a tray of THIS layout's net fraction "
                  << netFraction(geo) << " would need\n";
    }
    if (geo.bollesFair)
        std::cout << "  pressure drop: Bolles & Fair, h_d + beta (h_w + h_ow)"
                     " (Perry 9th ed. Eqs. 14-100..14-109)\n";
    if (geo.holeAreaFrac < 0.10)
        std::cout << "  open area below 10 %: Fair's flood velocity x "
                  << holeAreaFloodFactor(geo.holeAreaFrac)
                  << " (Perry 9th ed. p. 14-36)\n";
    if (r.designed)
        std::cout << "  sized so no tray passes " << geo.floodFraction * 100.0
                  << " % of its flooding velocity\n";

    //  THE TWO SECTIONS, AND WHETHER THEY ARE FAR ENOUGH APART TO SWAGE.
    //  Printed only when the caller named a feed stage AND both sections hold
    //  a tray -- a column with all its trays on one side of the feed has one
    //  section and nothing to compare.
    if (r.diameterRectifying > 0.0 && r.diameterStripping > 0.0)
    {
        const scalar big = (r.diameterRounded > 0.0)
            ? r.diameterRounded : std::max(r.diameterRectifying, r.diameterStripping);
        const scalar sml = std::min(r.diameterRectifying, r.diameterStripping);
        const scalar gap = (std::max(r.diameterRectifying, r.diameterStripping) - sml)
                         / std::max(r.diameterRectifying, r.diameterStripping);
        std::cout << std::setprecision(3)
                  << "  by section: rectifying (above stage " << r.feedStage
                  << ") needs " << r.diameterRectifying << " m,  stripping needs "
                  << r.diameterStripping << " m"
                  << std::setprecision(1)
                  << "   (" << gap * 100.0 << " % apart)\n";
        //  A JUDGEMENT THE ENGINE DOES NOT MAKE.  Whether to swage is an
        //  ECONOMIC comparison -- the plate a narrower section saves against
        //  the transition cone, its fabrication and its inspection -- and
        //  this pass prices none of those.  It reports the gap against the
        //  band that is quoted for the decision and says which way the band
        //  points, never that the answer is optimal.
        if (gap < 0.15)
            std::cout << "  the two sections are within 15 % -- the usual"
                         " practice is to build the tower STRAIGHT at "
                      << std::setprecision(3) << big << " m rather than swage"
                         " it (the transition costs more than the plate it"
                         " saves).\n";
        else
            std::cout << "  the two sections differ by more than 15 % -- a"
                         " SWAGED tower is worth pricing here, against a"
                         " straight one at " << std::setprecision(3) << big
                      << " m.  The comparison is economic; Choupo does not"
                         " cost the transition.\n";
    }

    if (verbosity >= 3)
    {
        std::cout << "\n  stage    F_LV    C_SB    u_v    u_flood   %flood"
                     "    h_t     dP      h_b   h_b,max\n"
                     "                   (m/s)  (m/s)   (m/s)             (mm)"
                     "    (Pa)    (mm)    (mm)\n";
        for (const auto& s : r.stages)
            std::cout << "  " << std::setw(5) << s.index
                      << std::setprecision(4) << std::setw(8) << s.F_LV
                      << std::setprecision(3) << std::setw(8) << s.C_SB
                      << std::setw(8) << s.uVapour
                      << std::setw(8) << s.uFlood
                      << std::setprecision(1) << std::setw(9) << s.floodApproach * 100.0
                      << std::setw(9) << s.h_t
                      << std::setw(9) << s.dP
                      << std::setw(9) << s.h_b
                      << std::setw(9) << s.h_bMax
                      << (s.downcomerFloods ? "   <- downcomer FLOODS" : "")
                      << (s.weeps ? "   <- WEEPS" : "")
                      << "\n";
    }

    //  THE DESIGN BY SECTION (C574): what a tray data sheet asks for, per
    //  section of the tower, read from the trays rated above.  The tower is
    //  rated at ONE diameter (the widest tray's), so the areas are the built
    //  tower's; the section's own requirement is printed beside them.
    if (r.feedStage > 0 && r.diameter > 0.0)
    {
        const Layout lay = layout(geo, r.diameter);
        const scalar At = lay.At, Ad = lay.Ad, Aa = lay.Aa;
        std::cout << std::setprecision(4)
                  << "\n  design by section (tower built at D = " << r.diameter << " m):"
                     "  A_tower " << At << " m2,  A_downcomer " << Ad
                  << (lay.twoPass ? " m2 (the larger kind)" : " m2 (each)")
                  << ",  A_net " << lay.Anet << " m2,  A_active " << Aa
                  << " m2,  A_holes " << lay.Ah << " m2,  weir "
                  << lay.lw << " m\n"
                  << "  section      trays   D_req   %flood    backup / limit   weir crest"
                     "    dP per tray     hole velocity / weep point\n"
                     "                        (m)     (max)        (mm, max)      (mm)    "
                     "      (Pa)             (min ratio)\n";
        for (int sec = 0; sec < 2; ++sec)
        {
            std::size_t nT = 0, nWeep = 0, nDc = 0;
            scalar fl = 0.0, hb = 0.0, hbLim = 0.0, owLo = 0.0, owHi = 0.0;
            scalar dpLo = 0.0, dpHi = 0.0, wr = 0.0;
            for (const auto& s : r.stages)
            {
                const bool rect = s.index < r.feedStage;
                if (rect != (sec == 0)) continue;
                const scalar ratio = (s.u_hMin > 0.0) ? s.u_h / s.u_hMin : 0.0;
                if (nT == 0) { owLo = owHi = s.h_ow; dpLo = dpHi = s.dP; wr = ratio; }
                ++nT;
                fl = std::max(fl, s.floodApproach);
                hb = std::max(hb, s.h_b);  hbLim = s.h_bMax;
                owLo = std::min(owLo, s.h_ow);  owHi = std::max(owHi, s.h_ow);
                dpLo = std::min(dpLo, s.dP);    dpHi = std::max(dpHi, s.dP);
                wr = std::min(wr, ratio);
                if (s.weeps) ++nWeep;
                if (s.downcomerFloods) ++nDc;
            }
            if (nT == 0) continue;
            std::cout << "  " << (sec == 0 ? "rectifying " : "stripping  ")
                      << std::setw(6) << nT
                      << std::setprecision(3) << std::setw(9)
                      << (sec == 0 ? r.diameterRectifying : r.diameterStripping)
                      << std::setprecision(1) << std::setw(8) << fl * 100.0
                      << std::setw(10) << hb << " / " << hbLim
                      << (nDc > 0 ? " FLOODS" : "       ")
                      << std::setw(6) << owLo << " - " << owHi
                      << std::setprecision(0) << std::setw(8) << dpLo << " - " << dpHi;
            if (r.weepChecked)
                std::cout << std::setprecision(2) << std::setw(12) << wr
                          << (nWeep > 0 ? "  (" + std::to_string(nWeep) + " tray(s) WEEP)"
                                        : "  (none weeps)");
            else
                std::cout << "     not checked (no K2)";
            std::cout << "\n";
        }
        std::cout << std::setprecision(3);
    }

    std::cout << std::setprecision(1)
              << "  worst tray: " << r.floodApproachMax * 100.0 << " % of flood on stage "
              << r.floodStage << "    column dP = " << std::setprecision(2)
              << r.dPColumn / 1000.0 << " kPa    max downcomer backup "
              << std::setprecision(1) << r.backupMax << " mm\n";

    if (r.floodApproachMax >= 1.0)
        std::cout << "  WARNING: stage " << r.floodStage << " is AT OR ABOVE its flooding "
                     "velocity -- the vapour carries the liquid up with it and the column "
                     "separates nothing.  Widen it, space the trays further apart, or cut "
                     "the reflux.\n";
    else if (r.floodApproachMax > 0.85 && !r.designed)
        std::cout << "  NOTE: the worst tray runs above 85 % of flood -- little margin for "
                     "a feed upset.\n";
    if (r.nDcFlood > 0)
        std::cout << "  WARNING: " << r.nDcFlood << " tray(s) back the downcomer above "
                     "half the (spacing + weir) -- the column floods from below\n";
    if (!r.weepChecked)
        std::cout << "  weeping NOT checked: give `K2` (read off the Eduljee 1959 weep-point "
                     "chart, as reproduced by Sinnott / Towler, against h_w + h_ow; no "
                     "published algebraic fit is shipped) and the check runs\n";
    else if (r.nWeeping > 0)
        std::cout << "  WARNING: " << r.nWeeping << " tray(s) weep -- the hole velocity "
                     "falls below the weep point, liquid rains through\n";
    if (r.lowFlowParam)
        std::cout << "  NOTE: some tray has F_LV < 0.03, where the Lygeros-Magoulas fit of "
                     "Fair's chart is known to bend the wrong way.  Read C_SB off the chart "
                     "there; do not trust these flood numbers.\n";
    std::cout << "\n";
}

} // namespace Choupo
