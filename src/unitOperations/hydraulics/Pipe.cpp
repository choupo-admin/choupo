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

#include "Pipe.H"
#include "NonNewtonianPipe.H"
#include "core/PropertySourceLog.H"
#include "thermo/LiquidPropertyDoor.H"
#include "unitOperations/UnitTypedProperties.H"   // a property typed in `operation` is refused by name (C421)
#include "core/Advisory.H"                          // the transition-band announcement
#include "core/Constants.H"
#include "unitOperations/flash/IsothermalFlash.H"   // feed-flash for the gas-liquid split
#include "unitOperations/flash/StreamEquilibrium.H" // the supercritical discard (one home)
#include "unitOperations/hydraulics/friction/FrictionFactorCorrelation.H"

#include <cmath>
#include <iomanip>
#include <iostream>
#include <map>
#include <optional>
#include <sstream>
#include <stdexcept>

namespace Choupo {

namespace {

// Standard gravitational acceleration [m/s^2] (CODATA / ISO 80000).  Kept
// local to the pipe model; core/Constants.H carries no gravity term and is
// a founder-managed file we deliberately do not touch.
constexpr scalar g_standard = 9.80665;

// Laminar/turbulent regime boundary (classical pipe-flow CONVENTION, not a
// law: a carefully undisturbed flow has stayed laminar far above 4000, and
// sustained turbulence is possible from about 2040 -- DEV.md 4c C155).
constexpr scalar Re_laminar = pipeLaminarBelowRe;   // below: taken as laminar
constexpr scalar Re_turb    = pipeTurbulentAboveRe;   // above: taken as turbulent

//  THE FOUR FRICTION-FACTOR EXPRESSIONS THAT USED TO LIVE HERE -- the exact
//  laminar law, Blasius, Haaland, Colebrook-White and Churchill -- moved on
//  2026-08-25 to `friction/FrictionFactorCorrelation.{H,cpp}`, where each one
//  is a registered object carrying the window its own authors stated, its
//  primary citation, and a verify() against a published anchor.
//
//  They were correct here and unreachable: a student could not name one,
//  could not evaluate it without building a pipe around it, and had no way
//  to discover that the four disagree.  `choupoProps frictionBench` now
//  answers all of that, and this unit reads the same objects it does.
//
//  The numbers did not move: all three hydraulics goldens are byte-identical.

//  THE KIND IS IN THE NAME (C1068): the Darcy factor, four times the Fanning one
//  that an exchanger's Kern sheet and Metzner and Reed use.  `frictionFactor` is
//  the same number under its older name, kept for the recorders that read it.
void publishFriction(std::map<std::string, scalar>& kpis, scalar fDarcy)
{
    kpis["frictionFactorDarcy"] = fDarcy;
    kpis["frictionFactor"]      = fDarcy;
}

} // anonymous namespace

int Pipe::solve(const DictPtr& dict,
                const ThermoPackage& thermo,
                int verbosity)
{
    auto feedDict = dict->subDict("feed");
    auto operDict = dict->subDict("operation");
    auto compDict = dict->subDict("composition");

    //  A PIPE BLOCK DOES NOT CARRY A PROPERTY (DEV.md 4c C421, door slice A).
    //  A liquid viscosity, a surface tension or a GAS viscosity typed in
    //  `operation` (or in its `twoPhase` block) is refused BY NAME with the
    //  line to write in the property dictionary; the pipe asks the package.
    unitTypedProperties::refuse(operDict, "pipe '" + (dict->name().empty() ? type() : dict->name()) + "': ", "pipe",
        { { "gasViscosity", "`transport { vapour { viscosity { model <word>; } } }` (or a `measured` record)" } });

    const scalar F   = feedDict->lookupScalar("F", Dims::molarFlow);  // kmol/s
    const scalar T   = feedDict->lookupScalar("T", Dims::temperature);
    const scalar Pin = feedDict->lookupScalar("P", Dims::pressure);

    // ---- Composition (mole fractions, renormalised) ---------------------
    const std::size_t n = thermo.n();
    sVector z(n, 0.0);
    scalar zsum = 0.0;
    for (const auto& key : compDict->keys())
    {
        const std::size_t i = thermo.indexOf(key);
        z[i] = compDict->lookupScalar(key);
        zsum += z[i];
    }
    if (zsum <= 0.0)
        throw std::runtime_error("Pipe: empty / zero composition.");
    for (auto& v : z) v /= zsum;

    // ---- Geometry -------------------------------------------------------
    auto geom = operDict->subDict("geometry");
    const scalar D   = geom->lookupScalar("D",         Dims::length);
    const scalar L   = geom->lookupScalar("L",         Dims::length);
    const scalar eps = geom->lookupScalar("roughness", Dims::length);
    const scalar dz  = geom->lookupScalarOrDefault("dz", 0.0, Dims::length);

    if (D <= 0.0 || L < 0.0 || eps < 0.0)
        throw std::runtime_error(
            "Pipe: geometry requires D > 0, L >= 0, roughness >= 0.");

    // Sum of fitting loss coefficients Σ K (minor losses).  Each entry is a
    // sub-dict { K <coeff>; count <n=1>; }.  Absent block -> Σ K = 0.
    scalar sumK = 0.0;
    if (geom->found("fittings"))
    {
        for (const auto& f : geom->lookupDictList("fittings"))
        {
            const scalar K     = f->lookupScalar("K");
            const scalar count = f->lookupScalarOrDefault("count", 1.0);
            sumK += K * count;
        }
    }

    // =====================================================================
    //  GAS-LIQUID TWO-PHASE FLOW  (Layer 1: homogeneous / Lockhart-Martinelli)
    //
    //  Activates AUTOMATICALLY when the feed flashes two-phase (0 < V/F < 1) at
    //  (T, Pin) -- the inlet vapour fraction the flowsheet resolves.  A single-
    //  phase feed falls through to the liquid path below (unchanged).  The
    //  correlations are general (need rho_L, rho_G, mu_L, mu_G) but were
    //  developed and validated on AIR-WATER / STEAM-WATER -- the solid case.
    // =====================================================================
    {
        FlashInput fin;  fin.F = F;  fin.T = T;  fin.P = Pin;  fin.z = z;
        FlashOptions fo; fo.verbosity = 0;
        //  A two-phase root above every present component's Tc is not a
        //  split, and must not switch the two-phase correlations on: the one
        //  home discards it and the feed is the single fluid phase (DEV.md
        //  §5 2026-09-26, named there; C34).  Said once, here.
        //
        //  AN INLET THAT DECLARES A SINGLE PHASE IS NOT FLASHED: its regime IS
        //  the declaration (`flashState::declaredSinglePhase`), as the energy
        //  report prices it.  On a pure fluid's saturation curve a flash at
        //  (T, P) returns the side the last digits of P fall on, so a
        //  `phase liquid;` IF97 water at 550 K was refused as an all-vapour
        //  feed or for a missing liquid viscosity according to the 1e-9 of P
        //  (review TD-03, 2026-11-13).
        //  A PURE FLUID'S WET INLET IS REFUSED BY NAME.  A stream that pins
        //  (or carries, from its producer) 0 < vf < 1 on a sole component IS
        //  the state; re-flashing (T, P) would return the side the last digits
        //  of P fall on and class it all vapour -- the gas line would then
        //  publish vf = 1 from a 0.87 inlet (review, 2026-11-29).  The two-phase
        //  correlations below need the phase split of a feed whose pressure
        //  moves along the line; on a pure fluid the plateau moves with P and
        //  this unit carries no (P, H) outlet quality, so it names the refusal.
        if (const auto qWet = flashState::pinnedPureQuality(
                feedDict, T, Pin, z, thermo,
                "pipe '" + (dict->name().empty() ? type() : dict->name()) + "'"))
        {
            std::ostringstream m;
            m << "pipe '" << (dict->name().empty() ? type() : dict->name())
              << "': the inlet is wet steam / a wet pure fluid (vf=" << *qWet
              << "): this pipe models single-phase gas or liquid lines (and"
                 " gas-liquid mixtures of two or more components, flashed at"
                 " the inlet).  Declare the inlet `phase liquid;` or"
                 " `phase vapour;`, or separate the phases first (a flash"
                 " drum) and pipe each one.";
            throw std::runtime_error(m.str());
        }
        const std::optional<scalar> declared =
            flashState::declaredSinglePhase(feedDict);
        std::string scDiscarded;
        FlashSolution fs;
        if (declared)
        {
            fs.converged = true;
            fs.V_over_F  = *declared;
            fs.x = z;  fs.y = z;
            fs.regime = *declared > 0.5 ? "declared vapour"
                                        : "declared liquid";
        }
        else
        {
            fs = flashState::flashDiscardingSupercriticalSplit(
                fin, thermo, fo, scDiscarded);
            flashState::reportSupercriticalDiscard(scDiscarded, "pipe",
                                                   "pipe inlet regime",
                                                   verbosity);
        }
        const scalar VF = (fs.converged && std::isfinite(fs.V_over_F))
            ? std::min(1.0, std::max(0.0, fs.V_over_F)) : 0.0;

        //  AN ALL-VAPOUR INLET IS A GAS LINE (C506).  Until then it was
        //  REFUSED BY NAME (DEV.md C35 item 8, Vitor 2026-10-05): the
        //  single-phase path below is INCOMPRESSIBLE and LIQUID, and a gas
        //  priced through it -- an RR V/F of 1, or a supercritical root
        //  discarded to the single fluid phase -- got a liquid Delta-P at exit 0
        //  (found C34, DEV.md section 5).  The gas now has its own equation and
        //  never reaches the liquid arithmetic.  A TWO-PHASE inlet has its own
        //  correlations just above (witness pipe02_airwater_twophase).
        if (fs.converged && VF >= 1.0 - 1.0e-6)
        {
            //  THE GAS LINE (C506): an all-vapour inlet takes the compressible
            //  isothermal pipe equation instead of the old refusal.  Its own
            //  refusals (no gas viscosity, a sloped line, a choked line) are
            //  by name, inside `solveGasLine`.
            return solveGasLine(dict, operDict, thermo, verbosity, F, T, Pin, z,
                                D, L, eps, dz, sumK, fs.regime);
        }

        if (VF > 1.0e-6 && VF < 1.0 - 1.0e-6)
        {
            const DictPtr tpDict = operDict->found("twoPhase")
                ? operDict->subDict("twoPhase") : DictPtr();
            const std::string tpModel = tpDict
                ? tpDict->lookupWordOrDefault("model", "LockhartMartinelli")
                : "LockhartMartinelli";
            const std::string fricModel = dict->lookupWordOrDefault("model",
                operDict->lookupWordOrDefault("model", "Churchill"));
            const scalar relRough2 = eps / D;
            //  THE SAME ONE HOME.  This lambda used to repeat the model
            //  if-chain that sat 300 lines below it -- one file, one
            //  decision, two transcriptions, and the two could drift the
            //  moment a fifth correlation was added to only one of them.
            //  Both go through the factory now.
            FrictionFactorCorrelation::registerBuiltins();     // idempotent
            auto fricCorr = FrictionFactorCorrelation::New(fricModel);
            auto fricF = [&, relRough2](scalar Re) -> scalar {
                FrictionContext fc;
                fc.Re = Re;
                fc.relRough = relRough2;
                return fricCorr->evaluate(fc).f;
            };

            // Phase compositions, molar masses, mass flows
            const sVector& yv = fs.y;  const sVector& xl = fs.x;
            scalar MWg = 0.0, MWl = 0.0;
            for (std::size_t i = 0; i < n; ++i)
            { MWg += yv[i] * thermo.comp(i).MW();  MWl += xl[i] * thermo.comp(i).MW(); }
            const scalar Wg = VF * F * MWg;            // kg/s gas
            const scalar Wl = (1.0 - VF) * F * MWl;    // kg/s liquid
            const scalar Wtot = Wg + Wl;
            const scalar quality = Wg / Wtot;          // mass quality (vapour)

            // The flash may leave a TRACE of a supercritical component (T > Tc,
            // e.g. N2 at 25 C) in the liquid -- it cannot be liquid, and it
            // poisons the liquid property models (Rackett density, Vogel viscosity
            // return NaN above Tc).  Clean it for the LIQUID-phase properties:
            // drop finite-Tc components below T and renormalise (their mass is
            // already counted in MWl above; this is the property composition only).
            sVector xlp = xl;  scalar xlpSum = 0.0;
            for (std::size_t i = 0; i < n; ++i)
            {
                const scalar Tc = thermo.comp(i).Tc();
                if (Tc > 0.0 && T > Tc) xlp[i] = 0.0;
                xlpSum += xlp[i];
            }
            if (xlpSum > 0.0) for (auto& v : xlp) v /= xlpSum;
            else              xlp = xl;        // pathological: nothing condensable

            // Phase properties (rho per phase; mu from override or thermo)
            const scalar rhoG = thermo.density(T, Pin, yv,  DensityPhase::Vapour);
            const scalar rhoL = liquidProperty::evaluate(thermo, liquidProperty::Property::density, T, Pin, xlp).value;
            if (rhoG <= 0.0 || rhoL <= 0.0)
                throw std::runtime_error("Pipe(two-phase): non-physical phase density.");
            //  Every phase property is the package's (the door for the liquid, the
            //  package's own vapour viscosity law for the gas): none is typed here.
            scalar muL, muG;
            if (thermo.hasLiquidViscosity()) muL = liquidProperty::evaluate(thermo, liquidProperty::Property::viscosity, T, Pin, xlp).value;
            else throw std::runtime_error("Pipe(two-phase): no liquid viscosity -- add `transport { liquid {"
                " viscosity { model Vogel; } } }` (or a `measured` record) to the property dictionary.");
            muG = thermo.viscosityGas(T, yv);   // throws with its own remedy if absent
            if (muL <= 0.0 || muG <= 0.0)
                throw std::runtime_error("Pipe(two-phase): non-physical phase viscosity.");

            const scalar area = constant::pi * D * D / 4.0;
            const scalar jG = (Wg / rhoG) / area;      // superficial gas velocity [m/s]
            const scalar jL = (Wl / rhoL) / area;      // superficial liquid velocity
            const scalar Re_Ls = rhoL * jL * D / muL;  // liquid flowing alone
            const scalar Re_Gs = rhoG * jG * D / muG;  // gas flowing alone

            scalar dP_fric = 0.0, holdupL = 0.0, rhoMix = 0.0, X = 0.0, phiL2 = 1.0;
            std::string regime2;
            if (tpModel == "homogeneous")
            {
                // Pseudo-fluid: no-slip density + McAdams viscosity, single-phase Darcy.
                const scalar rhoH = 1.0 / (quality / rhoG + (1.0 - quality) / rhoL);
                const scalar muH  = 1.0 / (quality / muG  + (1.0 - quality) / muL);
                const scalar vH   = Wtot / (rhoH * area);
                const scalar fH   = fricF(rhoH * vH * D / muH);
                dP_fric  = fH * (L / D) * (0.5 * rhoH * vH * vH);
                const scalar voidFrac = jG / (jG + jL);    // no-slip
                holdupL  = 1.0 - voidFrac;
                rhoMix   = rhoH;
                regime2  = "homogeneous (no-slip)";
            }
            else if (tpModel == "LockhartMartinelli")
            {
                // Phase-alone gradients -> Martinelli X -> Chisholm multiplier phi_L^2.
                const scalar dPdz_L = fricF(Re_Ls) * (1.0 / D) * (0.5 * rhoL * jL * jL);
                const scalar dPdz_G = fricF(Re_Gs) * (1.0 / D) * (0.5 * rhoG * jG * jG);
                X = std::sqrt(dPdz_L / dPdz_G);
                // Chisholm C from each phase's regime alone (Re < 1000 = viscous/laminar).
                const bool lamL = Re_Ls < 1000.0, lamG = Re_Gs < 1000.0;
                scalar C; std::string cc;
                if      (!lamL && !lamG) { C = 20.0; cc = "tt"; }
                else if ( lamL && !lamG) { C = 12.0; cc = "vt"; }
                else if (!lamL &&  lamG) { C = 10.0; cc = "tv"; }
                else                     { C =  5.0; cc = "vv"; }
                phiL2   = 1.0 + C / X + 1.0 / (X * X);
                dP_fric = phiL2 * dPdz_L * L;
                // Butterworth (1975) fit of the Lockhart-Martinelli void fraction.
                const scalar voidFrac = 1.0 / (1.0 + 0.28 * std::pow(X, 0.71));
                holdupL = 1.0 - voidFrac;
                rhoMix  = holdupL * rhoL + voidFrac * rhoG;
                regime2 = "Lockhart-Martinelli (" + cc + ", C=" + std::to_string((int)C) + ")";
            }
            else if (tpModel == "Friedel")
            {
                // Friedel (1979): a general two-phase multiplier on the TOTAL mass
                // flux flowing as liquid; needs surface tension (Weber number).
                const scalar sigma = liquidProperty::evaluate(thermo, liquidProperty::Property::surfaceTension, T, Pin, xlp).value;
                if (sigma <= 0.0) throw std::runtime_error("Pipe(Friedel): non-physical surface tension.");
                const scalar G    = Wtot / area;                         // mass flux kg/m2.s
                const scalar rhoH = 1.0 / (quality / rhoG + (1.0 - quality) / rhoL);
                const scalar fLO  = fricF(G * D / muL);                  // total flow as liquid
                const scalar fGO  = fricF(G * D / muG);                  // total flow as gas
                const scalar Efr  = (1.0 - quality) * (1.0 - quality)
                                  + quality * quality * (rhoL * fGO) / (rhoG * fLO);
                const scalar Ffr  = std::pow(quality, 0.78) * std::pow(1.0 - quality, 0.224);
                const scalar Hfr  = std::pow(rhoL / rhoG, 0.91) * std::pow(muG / muL, 0.19)
                                  * std::pow(1.0 - muG / muL, 0.7);
                const scalar Fr   = G * G / (g_standard * D * rhoH * rhoH);   // Froude
                const scalar We   = G * G * D / (rhoH * sigma);              // Weber
                phiL2   = Efr + 3.24 * Ffr * Hfr / (std::pow(Fr, 0.045) * std::pow(We, 0.035));
                const scalar dPdz_LO = fLO * (1.0 / D) * (G * G / (2.0 * rhoL));
                dP_fric = phiL2 * dPdz_LO * L;
                const scalar voidFrac = jG / (jG + jL);   // homogeneous void (Friedel is friction-only)
                holdupL = 1.0 - voidFrac;
                rhoMix  = holdupL * rhoL + voidFrac * rhoG;
                regime2 = "Friedel (phi_LO^2)";
            }
            else if (tpModel == "BeggsBrill")
            {
                // Beggs & Brill (1973): flow-pattern map + holdup (+ inclination)
                // + a two-phase friction-factor ratio.  Needs surface tension.
                const scalar sigma = liquidProperty::evaluate(thermo, liquidProperty::Property::surfaceTension, T, Pin, xlp).value;
                if (sigma <= 0.0) throw std::runtime_error("Pipe(BeggsBrill): non-physical surface tension.");
                const scalar vm   = jG + jL;                    // mixture velocity
                const scalar lamL = jL / vm;                    // no-slip liquid holdup
                const scalar NFr  = vm * vm / (g_standard * D);
                const scalar NLV  = jL * std::pow(rhoL / (g_standard * sigma), 0.25);
                const scalar L1 = 316.0      * std::pow(lamL,  0.302);
                const scalar L2 = 0.0009252  * std::pow(lamL, -2.4684);
                const scalar L3 = 0.10       * std::pow(lamL, -1.4516);
                const scalar L4 = 0.5        * std::pow(lamL, -6.738);
                std::string pat;
                if      ((lamL < 0.01 && NFr < L1) || (lamL >= 0.01 && NFr < L2))    pat = "segregated";
                else if (lamL >= 0.01 && NFr >= L2 && NFr <= L3)                     pat = "transition";
                else if ((lamL >= 0.01 && lamL < 0.4 && NFr > L3 && NFr <= L1)
                      || (lamL >= 0.4 && NFr > L3 && NFr <= L4))                     pat = "intermittent";
                else                                                                pat = "distributed";
                auto HL0 = [&](scalar a, scalar b, scalar c)
                    { return std::max(lamL, a * std::pow(lamL, b) / std::pow(NFr, c)); };
                scalar Hl0;
                if      (pat == "segregated")   Hl0 = HL0(0.98,  0.4846, 0.0868);
                else if (pat == "intermittent") Hl0 = HL0(0.845, 0.5351, 0.0173);
                else if (pat == "distributed")  Hl0 = HL0(1.065, 0.5824, 0.0609);
                else { const scalar A = (L3 - NFr) / (L3 - L2);   // transition: interpolate
                       Hl0 = A * HL0(0.98, 0.4846, 0.0868) + (1.0 - A) * HL0(0.845, 0.5351, 0.0173); }
                // Inclination (theta from dz/L; horizontal -> psi = 1).
                const scalar sinth = (L > 0.0) ? std::max(-1.0, std::min(1.0, dz / L)) : 0.0;
                const scalar theta = std::asin(sinth);
                scalar psi = 1.0;
                if (std::abs(theta) > 1.0e-6)
                {
                    scalar d = 0, e = 0, ff = 0, gg = 0;  bool zeroC = false;
                    if (sinth >= 0.0) {            // uphill (Payne et al.)
                        if      (pat == "segregated")   { d=0.011; e=-3.768; ff=3.539;  gg=-1.614; }
                        else if (pat == "intermittent") { d=2.96;  e=0.305;  ff=-0.4473; gg=0.0978; }
                        else                            { zeroC = true; }   // distributed: C = 0
                    } else { d=4.70; e=-0.3692; ff=0.1244; gg=-0.5056; }     // downhill (all)
                    scalar Cbb = zeroC ? 0.0
                        : std::max(0.0, (1.0 - lamL) * std::log(d * std::pow(lamL, e)
                                       * std::pow(std::max(NLV,1e-9), ff) * std::pow(NFr, gg)));
                    const scalar s18 = std::sin(1.8 * theta);
                    psi = 1.0 + Cbb * (s18 - 0.333 * s18 * s18 * s18);
                }
                const scalar Hl    = std::max(lamL, std::min(1.0, Hl0 * psi));
                holdupL = Hl;
                const scalar rho_ns = rhoL * lamL + rhoG * (1.0 - lamL);
                const scalar mu_ns  = muL  * lamL + muG  * (1.0 - lamL);
                const scalar f_ns   = fricF(rho_ns * vm * D / mu_ns);
                const scalar yb     = lamL / (Hl * Hl);
                scalar S;
                if (yb > 1.0 && yb <= 1.2) S = std::log(2.2 * yb - 1.2);
                else { const scalar ly = std::log(std::max(yb, 1e-12));
                       const scalar den = -0.0523 + 3.182*ly - 0.8725*ly*ly + 0.01853*ly*ly*ly*ly;
                       S = (std::abs(den) > 1e-6) ? ly / den : 0.0; }
                const scalar f_tp = f_ns * std::exp(S);
                dP_fric = f_tp * (L / D) * (0.5 * rho_ns * vm * vm);
                rhoMix  = rhoL * Hl + rhoG * (1.0 - Hl);   // slip density for elevation
                phiL2   = std::exp(S);                     // report the friction multiplier
                regime2 = "Beggs-Brill (" + pat + ")";
            }
            else
                throw std::runtime_error("Pipe: unknown twoPhase model '" + tpModel
                    + "'.  homogeneous | LockhartMartinelli (Layer 1); Friedel | "
                      "BeggsBrill (Layer 2, need surface tension).");

            const scalar dP_elev = rhoMix * g_standard * dz;
            const scalar dP   = dP_fric + dP_elev;       // (fittings: Layer-2 item)
            const scalar Pout = Pin - dP;

            if (verbosity >= 2)
                std::cout << "\n=================  Pipe Result -- GAS-LIQUID TWO-PHASE  =============\n"
                          << "  Model:           " << regime2 << "   (friction: " << fricModel << ")\n"
                          << "  Inlet:           V/F = " << std::fixed << std::setprecision(4) << VF
                          << "   mass quality = " << quality << "\n"
                          << "  Gas phase:       rho_G = " << std::setprecision(3) << rhoG
                          << " kg/m3   mu_G = " << std::scientific << std::setprecision(3) << muG
                          << " Pa.s   j_G = " << std::fixed << std::setprecision(3) << jG << " m/s\n"
                          << "  Liquid phase:    rho_L = " << std::setprecision(2) << rhoL
                          << " kg/m3   mu_L = " << std::scientific << std::setprecision(3) << muL
                          << " Pa.s   j_L = " << std::fixed << std::setprecision(3) << jL << " m/s\n"
                          << "  Martinelli X:    " << std::setprecision(4) << X
                          << "   phi_L^2 = " << phiL2 << "\n"
                          << "  Liquid holdup:   " << std::setprecision(4) << holdupL
                          << "   (void = " << (1.0 - holdupL) << ")\n"
                          << "  dP friction:     " << (dP_fric * 1.0e-5) << "  bar\n"
                          << "  dP elevation:    " << (dP_elev * 1.0e-5) << "  bar   (rho_mix = "
                          << std::setprecision(2) << rhoMix << " kg/m3, dz = " << dz << " m)\n"
                          << "  dP (total):      " << std::setprecision(4) << (dP * 1.0e-5)
                          << "  bar   <- RESULT   P_out = " << (Pout * 1.0e-5) << " bar\n"
                          << "====================================================================\n\n";

            produced_.clear();
            ProcessStream out;
            out.name = "out";  out.F = F;  out.T = T;  out.P = Pout;  out.z = z;  out.vf = VF;
            produced_.push_back(out);

            kpis_.clear();
            kpis_["deltaP"]        = dP;        kpis_["dP_friction"]  = dP_fric;
            kpis_["dP_elevation"]  = dP_elev;   kpis_["P_in"]         = Pin;
            kpis_["P_out"]         = Pout;      kpis_["vaporFraction"]= VF;
            kpis_["quality_mass"]  = quality;   kpis_["holdup_liquid"]= holdupL;
            kpis_["voidFraction"]  = 1.0 - holdupL;
            kpis_["X_martinelli"]  = X;         kpis_["phi_L2"]       = phiL2;
            kpis_["jG"]            = jG;        kpis_["jL"]           = jL;
            kpis_["rho_G"]         = rhoG;      kpis_["rho_L"]        = rhoL;
            kpis_["Re_Ls"]         = Re_Ls;     kpis_["Re_Gs"]        = Re_Gs;
            kpis_["F"]             = F;
            return 0;
        }
    }

    // ---- Properties: density (liquid) and viscosity ---------------------
    //   rho from the thermoPackage liquid branch (Rackett / pure-fluid).
    const scalar rho = liquidProperty::evaluate(thermo, liquidProperty::Property::density, T, Pin, z).value;
    if (rho <= 0.0)
        throw std::runtime_error("Pipe: non-physical liquid density.");

    //  A liquid that declares a flow curve takes the non-Newtonian path (C421 (7); `solveNonNewtonian`, below).
    if (const rheology::FlowCurve* fc = thermo.flowCurveFor(z)) return solveNonNewtonian(*fc, dict, operDict, thermo, verbosity, F, T, Pin, z, D, L, dz, sumK, rho);

    //   Viscosity: the property dictionary's (door).  Required for Re.
    scalar mu;
    std::string muSource;
    if (thermo.hasLiquidViscosity())
    {
        mu = liquidProperty::evaluate(thermo, liquidProperty::Property::viscosity, T, Pin, z).value;
        muSource = "thermoPackage liquidViscosity";
    }
    else
    {
        throw std::runtime_error(
            "Pipe: no liquid viscosity available.  Add a "
            "`transport { liquid { viscosity { model Vogel; } } }` block "
            "(or a `measured` record) to the property dictionary.  "
            "The Reynolds number needs it; a viscosity is never typed in "
            "the pipe's `operation`.");
    }
    if (mu <= 0.0)
        throw std::runtime_error("Pipe: non-physical liquid viscosity.");

    // ---- Kinematics -----------------------------------------------------
    //   Volumetric flow Q = ṅ · v̄_molar = (F_mol/s) · (MW / rho).
    //   F is kmol/s -> mol/s = F*1000; MW in kg/kmol -> kg/mol = MW/1000;
    //   so F_mol*MW_per_mol = (F*1000)*(MW/1000) = F*MW  [kg/s].
    scalar MW_mix = 0.0;                                  // kg/kmol
    for (std::size_t i = 0; i < n; ++i)
        MW_mix += z[i] * thermo.comp(i).MW();
    const scalar massFlow = F * MW_mix;                  // kg/s
    const scalar Q_vol    = massFlow / rho;              // m^3/s
    const scalar area     = constant::pi * D * D / 4.0;  // m^2
    const scalar v        = Q_vol / area;                // m/s
    const scalar Re       = rho * v * D / mu;
    const scalar relRough = eps / D;

    // ---- Friction factor: select the sub-model (the `model` slot) -------
    const std::string modelName = dict->lookupWordOrDefault(
        "model", operDict->lookupWordOrDefault("model", "Churchill"));

    // Regime classification (for the report + KPI; Churchill is smooth
    // across it, the other two switch to 64/Re below 2300).  A smooth f is
    // not a determined regime: the transition band is announced below.
    int regimeCode;          // 0 laminar, 1 transition, 2 turbulent
    std::string regime;
    if (Re < Re_laminar)      { regimeCode = 0; regime = "laminar";    }
    else if (Re < Re_turb)    { regimeCode = 1; regime = "transition"; }
    else                      { regimeCode = 2; regime = "turbulent";  }

    //  ONE HOME FOR THE FRICTION FACTOR (2026-08-25).  These four
    //  expressions used to live as free functions in this file, reachable
    //  only by building a pipe around them: a student could not name them,
    //  evaluate one, or learn that they DISAGREE.  They are a registered
    //  family now (FrictionFactorCorrelation), each carrying the window its
    //  own authors stated, its primary citation, and a verify() against a
    //  published anchor -- the same discipline the Nusselt family has had
    //  since it was written, applied to a second family instead of being
    //  admired in the first.
    //
    //  The NUMBERS ARE UNCHANGED and that is checked, not asserted: the
    //  correlations substitute the exact laminar law below Re = 2300 exactly
    //  as this if-chain did, and every pipe golden in the corpus is
    //  byte-identical.  A refactor that moves an answer is not a refactor.
    FrictionFactorCorrelation::registerBuiltins();      // idempotent
    scalar f;
    {
        auto corr = FrictionFactorCorrelation::New(modelName);
        FrictionContext fc;
        fc.Re = Re;
        fc.relRough = relRough;
        f = corr->evaluate(fc).f;
    }

    //  THE TRANSITION BAND IS NOT A CURVE (DEV.md 4c C155).  Between
    //  Re_laminar and Re_turb laminar pipe flow is linearly stable but a
    //  large enough disturbance makes it turbulent, so whether this line runs
    //  laminar, turbulent or intermittent depends on the disturbances it
    //  meets (inlet, vibration, the wall) and NOT on Re alone; the friction
    //  factor there is not a function of Re, and no correlation predicts it.
    //  What the declared correlation returns is an interpolation (Churchill's
    //  smooth blend of the two asymptotes) or a turbulent fit evaluated below
    //  the Re it was fitted for (Colebrook, Haaland).  The number is kept --
    //  a solver needs a continuous f, and no answer moves -- but it is SAID,
    //  once per unit, into the caveat block.  Single-phase path only: the
    //  two-phase branch above reads its own regime words.
    if (regimeCode == 1)
    {
        const std::string unitName = dict->name();
        const std::string locus =
            "Pipe" + (unitName.empty() ? std::string() : " '" + unitName + "'");
        std::ostringstream m;
        m << "Re = " << std::fixed << std::setprecision(0) << Re
          << " lies in the laminar-turbulent transition band ("
          << Re_laminar << " <= Re < " << Re_turb << "), where the regime is"
             " not determined by Re: laminar, turbulent or intermittent flow"
             " depends on the disturbances the line meets (inlet, vibration,"
             " the wall), and no correlation predicts f there.  f = "
          << std::setprecision(5) << f << " is " << modelName
          << (modelName == "Churchill"
                  ? "'s smooth interpolation between the laminar and turbulent"
                    " laws"
                  : "'s turbulent fit evaluated below the Re it was fitted"
                    " for")
          << ", kept so the solve stays continuous -- an interpolation, not a"
             " prediction.  A design should move the line out of the band"
             " (change D or the flow).";
        if (AdvisoryLog::instance().addAnnouncedOnce(
                "pipeTransition:" + unitName, "validity", "warning", locus,
                m.str()))
            std::cerr << "[pipe] " << locus << ": " << m.str() << "\n";
    }

    // ---- Mechanical energy balance: the three ΔP contributions ----------
    const scalar velHead     = 0.5 * rho * v * v;             // Pa
    const scalar dP_friction = f * (L / D) * velHead;         // distributed
    const scalar dP_fittings = sumK * velHead;                // minor losses
    const scalar dP_elevation = rho * g_standard * dz;       // static head
    const scalar dP = dP_friction + dP_fittings + dP_elevation;

    const scalar Pout = Pin - dP;
    // Friction head loss h_f = (dP_friction + dP_fittings)/(rho g)  [m].
    const scalar head_loss = (dP_friction + dP_fittings)
                           / (rho * g_standard);

    if (Pout <= 0.0)
        std::cerr << "WARNING: pipe outlet pressure is non-positive ("
                  << (Pout * 1.0e-5) << " bar).  The computed ΔP ("
                  << (dP * 1.0e-5) << " bar) exceeds the inlet pressure --- "
                     "the line is grossly undersized or too long for this "
                     "flow.  Use a larger D or a pump.\n";

    if (verbosity >= 2)
    {
        std::cout << "\n==============================  Pipe Result  ========================\n"
                  << "  Friction model:  " << modelName << "   (" << regime << ")\n"
                  << "  Geometry:        D = " << std::fixed << std::setprecision(4)
                  << D << " m   L = " << std::setprecision(2) << L
                  << " m   eps/D = " << std::scientific << std::setprecision(3)
                  << relRough << "   Σ K = " << std::fixed << std::setprecision(2)
                  << sumK << "\n"
                  << "  Fluid:           rho = " << std::fixed << std::setprecision(2)
                  << rho << " kg/m3   mu = " << std::scientific << std::setprecision(4)
                  << mu << " Pa.s  (" << muSource << ")\n"
                  << "  Flow:            Q = " << std::scientific << std::setprecision(4)
                  << Q_vol << " m3/s   v = " << std::fixed << std::setprecision(4)
                  << v << " m/s   Re = " << std::setprecision(1) << Re << "\n"
                  << "  Friction factor: f_Darcy = " << std::fixed << std::setprecision(6)
                  << f << "\n"
                  << "  dP friction:     " << std::setprecision(4)
                  << (dP_friction * 1.0e-5) << "  bar\n"
                  << "  dP fittings:     " << (dP_fittings * 1.0e-5) << "  bar\n"
                  << "  dP elevation:    " << (dP_elevation * 1.0e-5)
                  << "  bar   (Δz = " << std::setprecision(2) << dz << " m)\n"
                  << "  ΔP (total):      " << std::setprecision(4)
                  << (dP * 1.0e-5) << "  bar   <- RESULT (computed, not a spec)\n"
                  << "  head loss:       " << std::setprecision(3) << head_loss
                  << "  m   (friction + fittings)\n"
                  << "  P_in:            " << std::setprecision(4)
                  << (Pin * 1.0e-5) << "  bar\n"
                  << "  P_out:           " << (Pout * 1.0e-5) << "  bar   <- result\n"
                  << "=====================================================================\n\n";
    }

    // ---- Produced stream: inlet with P reduced by ΔP --------------------
    produced_.clear();
    ProcessStream out;
    out.name = "out";
    out.F    = F;
    out.T    = T;          // incompressible, T held
    out.P    = Pout;
    out.z    = z;
    out.vf   = 0.0;        // single-phase liquid
    produced_.push_back(out);

    // ---- KPIs -----------------------------------------------------------
    kpis_.clear();
    kpis_["deltaP"]         = dP;
    kpis_["dP_friction"]    = dP_friction;
    kpis_["dP_fittings"]    = dP_fittings;
    kpis_["dP_elevation"]   = dP_elevation;
    kpis_["P_in"]           = Pin;
    kpis_["P_out"]          = Pout;
    kpis_["velocity"]       = v;
    kpis_["reynolds"]       = Re;
    publishFriction(kpis_, f);
    kpis_["regime"]         = static_cast<scalar>(regimeCode);
    kpis_["head_loss_m"]    = head_loss;
    kpis_["density"]        = rho;
    kpis_["viscosity"]      = mu;
    kpis_["F"]              = F;

    return 0;
}


//  The non-Newtonian path of `solve` (C421 (7)), kept apart so that the Newtonian path keeps its lines.
int Pipe::solveNonNewtonian(const rheology::FlowCurve& fc, const DictPtr& dict, const DictPtr& operDict,
                            const ThermoPackage& thermo, int verbosity, scalar F, scalar T, scalar Pin,
                            const sVector& z, scalar D, scalar L, scalar dz, scalar sumK, scalar rho)
{
        const std::string unitName = dict->name().empty() ? type() : dict->name();
        const std::string locus = "pipe '" + unitName + "'";
        scalar MWm = 0.0;
        for (std::size_t i = 0; i < thermo.n(); ++i) MWm += z[i] * thermo.comp(i).MW();
        const scalar massFlow = F * MWm;                        // kg/s
        const scalar Qv       = massFlow / rho;                 // m^3/s
        const scalar areaNN   = constant::pi * D * D / 4.0;
        const scalar vNN      = Qv / areaNN;                    // m/s
        const scalar ReCritical = nonNewtonianPipe::laminarLimitReMR;   // p. 133

        //  The laminar wall stress (eq. 3.46 inverted) and the share of the flow
        //  the chord below the lowest measured rate carries.
        const scalar tauLam = nonNewtonianPipe::wallStress(fc, D, vNN);
        scalar tailShare = 0.0;
        nonNewtonianPipe::meanVelocity(fc, D, tauLam, &tailShare);
        const scalar nLam = nonNewtonianPipe::nPrime(fc, D, vNN);
        const scalar rateNominal = 8.0 * vNN / D;
        scalar tauW = tauLam;
        scalar Re_MR = 8.0 * rho * vNN * vNN / tauLam;          // = rho v D / mu_eff, eq. 3.58
        scalar nP = nLam;
        std::string regimeNN = "laminar";
        int regimeCodeNN = 0;
        std::string turbWords;
        scalar fFanning = tauLam / (0.5 * rho * vNN * vNN);

        if (fc.viscoelastic && Re_MR >= ReCritical)
            throw std::runtime_error(locus + ": the flow curve " + fc.name + " is declared viscoelastic and Re_MR = "
                + std::to_string(Re_MR) + " is past the laminar limit " + std::to_string(ReCritical)
                + ": REFUSED (R9) -- the book gives no generalised turbulent relation for viscoelastic fluids (p. 137) and no quantitative"
                  " laminar criterion for them (p. 133).");
        if (Re_MR >= ReCritical)
        {
            //  TURBULENT NON-NEWTONIAN FLOW IS REFUSED UNLESS A METHOD IS DECLARED (R9).
            std::string method;
            if (operDict->found("turbulent"))
            {
                const DictPtr td = operDict->subDict("turbulent");
                method = td->lookupWordOrDefault("method", "");
            }
            if (method.empty())
                throw std::runtime_error(locus + ": the flow of " + fc.name + " is past the laminar limit: Re_MR = "
                    + std::to_string(Re_MR) + " >= " + std::to_string(ReCritical) + " (Metzner-Reed Reynolds number, the book's figure for"
                    " time-independent fluids, p. 133).  REFUSED (R9): turbulent non-Newtonian flow has no method until the case declares one --"
                    " `operation { turbulent { method DodgeMetzner; } }` (eqs. 3.70-3.73, p. 138).  The book's warning: the published methods"
                    " differ by up to +-50 % among themselves (p. 150-151), unlike Newtonian turbulent flow (+-5 %).");
            if (method != "DodgeMetzner")
                throw std::runtime_error(locus + ": `turbulent { method " + method + "; }` -- this build carries DodgeMetzner only"
                    " (Chhabra & Richardson eqs. 3.70-3.73, p. 138).");
            if (Re_MR < 2900.0)
                throw std::runtime_error(locus + ": Re_MR = " + std::to_string(Re_MR) + " lies between the laminar limit " + std::to_string(static_cast<int>(ReCritical)) + " and the 2900 where the"
                    " Dodge-Metzner data begin (2900 <= Re_MR <= 36000, p. 138): the transition band, where no correlation predicts f.");
            //  Metzner-Reed route: n', m' at the PREVAILING wall stress from the laminar relation (p. 151).
            scalar tau = tauLam, nTurb = nLam, fF = fFanning, ReT = Re_MR;
            for (int it = 0; it < 200; ++it)
            {
                const scalar gammaNeeded = fc.rateAt(tau);
                fc.admitRate(gammaNeeded, locus + " (turbulent wall stress " + std::to_string(tau) + " Pa: the laminar relation is needed there)");
                const scalar Vp = nonNewtonianPipe::meanVelocity(fc, D, tau);
                nTurb = nonNewtonianPipe::nPrime(fc, D, Vp);
                const scalar mP = tau / std::pow(8.0 * Vp / D, nTurb);
                ReT = rho * std::pow(vNN, 2.0 - nTurb) * std::pow(D, nTurb) / (std::pow(8.0, nTurb - 1.0) * mP);
                fF = nonNewtonianPipe::dodgeMetznerF(ReT, nTurb);
                const scalar tauNew = fF * 0.5 * rho * vNN * vNN;
                if (std::fabs(tauNew - tau) < 1.0e-10 * tau) { tau = tauNew; break; }
                tau = 0.5 * (tau + tauNew);
            }
            if (ReT < 2900.0 || ReT > 36000.0 || nTurb < 0.36 || nTurb > 1.0)
                throw std::runtime_error(locus + ": Dodge-Metzner is outside the data it was fitted to: Re_MR = " + std::to_string(ReT)
                    + ", n' = " + std::to_string(nTurb) + " at the prevailing wall stress " + std::to_string(tau)
                    + " Pa (2900 <= Re_MR <= 36000, 0.36 <= n' <= 1, p. 138).");
            tauW = tau; nP = nTurb; Re_MR = ReT; fFanning = fF;
            regimeNN = "turbulent (Dodge-Metzner)"; regimeCodeNN = 2;
            turbWords = "turbulent: Dodge & Metzner 1959, eq. 3.73, with n' = " + std::to_string(nTurb)
                + " and m' at the prevailing wall stress " + std::to_string(tau) + " Pa; the book: the methods differ by up to +-50 % (p. 150-151)";
            AdvisoryLog::instance().addAnnouncedOnce("pipeNNTurbulent:" + unitName, "validity", "warning", locus, turbWords);
        }

        //  THE DOOR, FORM 3, at the wall stress (state, time dependence, domain: refused here).
        liquidProperty::Consumer who{ "pipe", unitName };
        const liquidProperty::ApparentViscosity av = liquidProperty::apparentViscosity(
            thermo, T, Pin, z, liquidProperty::Shear::stress(tauW), &who);
        const scalar gammaWall = av.shearRate;
        const scalar muEff = tauW * D / (8.0 * vNN);            // eq. 3.58: the EFFECTIVE viscosity (not the point value)
        const scalar mP = tauW / std::pow(8.0 * vNN / D, nP);

        if (tailShare > 1.0e-3)
        {
            char b[420];
            std::snprintf(b, sizeof b, "%.3g %% of the flow (eq. 3.46's integral) stands on shear rates below the lowest the record %s reaches (%.6g 1/s):"
                " the integral needs the curve from zero stress and a table does not give it, so the chord of the first segment is taken there",
                100.0 * tailShare, fc.name.c_str(), static_cast<double>(fc.gammaLoAuth));
            AdvisoryLog::instance().addAnnouncedOnce("pipeNNTail:" + unitName, "approximation", "info", locus, b);
        }
        if (sumK > 0.0)
            AdvisoryLog::instance().addAnnouncedOnce("pipeNNFittings:" + unitName, "validity", "warning", locus,
                "the fittings' Newtonian loss coefficients K are applied to a non-Newtonian liquid: the book finds little reliable information,"
                " Slatter found much larger losses for some clays and polymers, and in laminar flow K varies as 1/Re (p. 190); it is always"
                " preferable to test the fluid");

        const scalar velHeadN = 0.5 * rho * vNN * vNN;
        const scalar dP_fric  = 4.0 * tauW * L / D;                     // eq. 3.2: -dP/L = 4 tau_w / D
        const scalar dP_fit   = sumK * velHeadN;
        const scalar dP_elev  = rho * g_standard * dz;
        const scalar dPN      = dP_fric + dP_fit + dP_elev;
        const scalar PoutN    = Pin - dPN;
        const scalar fDarcy   = 4.0 * fFanning;
        if (PoutN <= 0.0)
            std::cerr << "WARNING: pipe outlet pressure is non-positive (" << (PoutN * 1.0e-5) << " bar).\n";

        if (verbosity >= 2)
        {
            std::cout << "\n==============================  Pipe Result (non-Newtonian)  ==========\n"
                      << "  Fluid:           rho = " << std::fixed << std::setprecision(2) << rho << " kg/m3,  flow curve " << fc.name
                      << " (" << fc.where << ")\n"
                      << "  Flow:            Q = " << std::scientific << std::setprecision(4) << Qv << " m3/s   v = " << std::fixed
                      << std::setprecision(4) << vNN << " m/s   8V/D = " << std::setprecision(3) << rateNominal << " 1/s\n"
                      << "  Regime:          " << regimeNN << " (laminar below Re_MR " << std::setprecision(0) << ReCritical << ")   Re_MR = " << std::setprecision(2) << Re_MR << "   n' = " << std::setprecision(4)
                      << nP << "   m' = " << mP << " Pa s^n'\n"
                      << "  Wall:            tau_w = " << std::setprecision(4) << tauW << " Pa   gamma_w = " << gammaWall
                      << " 1/s (the true wall rate, Rabinowitsch-Mooney)   mu_eff = tau_w D/(8V) = " << std::scientific << std::setprecision(4) << muEff << " Pa s\n"
                      << (fc.hasYield ? "  Plug:            R_p/R = tau_y/tau_w = " + std::to_string(fc.yield / tauW) + "   R_p = " + std::to_string(1000.0 * 0.5 * D * fc.yield / tauW) + " mm   V_plug = " + std::to_string(nonNewtonianPipe::plugVelocity(fc, D, tauW)) + " m/s\n" : std::string())
                      << "  Friction:        f_Fanning = " << std::fixed << std::setprecision(6) << fFanning << (regimeCodeNN == 0 ? "  (laminar 16/Re_MR = " + std::to_string(16.0 / Re_MR) + ")" : "  (" + regimeNN + ")")
                      << "   f_Darcy = 4 f_Fanning = " << fDarcy << "\n"
                      << "  dP friction:     " << std::setprecision(4) << (dP_fric * 1.0e-5) << " bar  (4 tau_w L / D)\n"
                      << "  dP fittings:     " << (dP_fit * 1.0e-5) << " bar\n"
                      << "  dP elevation:    " << (dP_elev * 1.0e-5) << " bar\n"
                      << "  dP (total):      " << (dPN * 1.0e-5) << " bar   <- RESULT   P_out = " << (PoutN * 1.0e-5) << " bar\n"
                      << "  Door (form 3):   " << av.domainWords << "; apparent viscosity at the wall " << std::scientific << std::setprecision(4)
                      << av.value << " Pa s\n"
                      << "=====================================================================\n\n";
        }

        produced_.clear();
        ProcessStream outNN;
        outNN.name = "out";  outNN.F = F;  outNN.T = T;  outNN.P = PoutN;  outNN.z = z;  outNN.vf = 0.0;
        produced_.push_back(outNN);
        kpis_.clear();
        kpis_["deltaP"] = dPN;            kpis_["dP_friction"] = dP_fric;   kpis_["dP_fittings"] = dP_fit;
        kpis_["dP_elevation"] = dP_elev;  kpis_["P_in"] = Pin;              kpis_["P_out"] = PoutN;
        kpis_["velocity"] = vNN;          kpis_["reynolds"] = Re_MR;        publishFriction(kpis_, fDarcy);
        kpis_["regime"] = static_cast<scalar>(regimeCodeNN);
        kpis_["head_loss_m"] = (dP_fric + dP_fit) / (rho * g_standard);
        kpis_["density"] = rho;           kpis_["viscosity"] = muEff;       kpis_["F"] = F;
        //  WHICH VISCOSITY (C1068): tau_w D/(8V), the one of a Newtonian liquid that would lose the same
        //  pressure; not the ratio tau/rate at the wall, which is what a property table prints.
        kpis_["viscosityEffective"] = muEff;
        kpis_["wallShearStress"] = tauW;  kpis_["wallShearRate"] = gammaWall;
        kpis_["nominalShearRate"] = rateNominal;
        kpis_["nPrime"] = nP;             kpis_["mPrime"] = mP;
        kpis_["viscosityApparentWall"] = av.value;
        kpis_["tailShare"] = tailShare < 1.0e-6 ? 0.0 : tailShare;   // below the quadrature's resolution: nothing stands on the chord
        if (fc.hasYield)
        {
            kpis_["yieldRatio"]   = fc.yield / tauW;                       // phi = tau_y / tau_w = R_p / R (eq. 3.18)
            kpis_["plugRadius"]   = 0.5 * D * fc.yield / tauW;             // m
            kpis_["plugVelocity"] = nonNewtonianPipe::plugVelocity(fc, D, tauW);   // m/s (eq. 3.40)
        }
        return 0;
}

// =========================================================================
//  THE COMPRESSIBLE ISOTHERMAL GAS LINE  (C506; Theory Guide, "Isothermal gas line")
//
//  Steady, isothermal, horizontal, constant-area flow of a single vapour
//  phase.  With c = P/rho (= Z R T / M, constant along the line because T is
//  held and Z is held at its inlet value), mass flux G = mdot / A and the
//  Darcy friction factor f:
//
//      dP/rho + u du + (f/2D) u^2 dL = 0 ,   u = G c / P
//   => (P1^2 - P2^2) = c G^2 [ f L/D + SUM K + 2 ln(P1/P2) ]       (exact)
//   => P2^2 = P1^2 - c G^2 [ f L/D + SUM K ]                       (mean density)
//
//  The mean-density line is the exact one with the logarithmic (acceleration)
//  term dropped, i.e. rho taken as the arithmetic mean of the inlet and outlet
//  densities.  Re = G D / mu is the same at every section (mu depends on T
//  only), so ONE friction factor serves the whole line.  dP/dL -> infinity at
//  P = G sqrt(c) (isothermal Mach number u / sqrt(c) = 1): the window.
// =========================================================================
int Pipe::solveGasLine(const DictPtr& dict, const DictPtr& operDict, const ThermoPackage& thermo,
                       int verbosity, scalar F, scalar T, scalar Pin, const sVector& z,
                       scalar D, scalar L, scalar eps, scalar dz, scalar sumK, const std::string& regimeWords)
{
    const std::string unitName = dict->name();
    const std::string locus = "Pipe" + (unitName.empty() ? std::string() : " '" + unitName + "'");
    const std::size_t n = thermo.n();

    //  ---- the window, part 1: what the model does not carry ------------------
    if (std::fabs(dz) > 0.0)
        throw std::runtime_error(locus + ": gas line REFUSED -- dz = " + std::to_string(dz) + " m.  The gas line is horizontal: the elevation"
            " head of a gas (rho g dz, with rho varying along the line) is not in the isothermal equation.  Set dz 0, or size the rise"
            " outside the flowsheet.");
    if (!thermo.hasTransport())
        throw std::runtime_error(locus + ": gas line REFUSED -- the inlet is all vapour and the property dictionary has no gas viscosity"
            " (Re needs it).  Add `transport { vapour { viscosity { model Chung; } } }` (or a `measured` record); a viscosity is never typed in"
            " the pipe's `operation`.");

    //  ---- properties: the package's vapour density and gas viscosity ---------
    const scalar rho1 = thermo.density(T, Pin, z, DensityPhase::Vapour);
    if (!(rho1 > 0.0) || !std::isfinite(rho1))
        throw std::runtime_error(locus + ": gas line -- non-physical vapour density at the inlet.");
    const scalar mu = thermo.viscosityGas(T, Pin, z);
    if (!(mu > 0.0) || !std::isfinite(mu))
        throw std::runtime_error(locus + ": gas line -- non-physical gas viscosity.");

    scalar MW = 0.0;                                       // kg/kmol
    for (std::size_t i = 0; i < n; ++i) MW += z[i] * thermo.comp(i).MW();
    const scalar mdot = F * MW;                            // kg/s
    const scalar area = constant::pi * D * D / 4.0;
    const scalar G    = mdot / area;                       // kg/(m2 s), constant along the line
    const scalar c    = Pin / rho1;                        // = Z R T / M   [Pa m3/kg = m2/s2]
    const scalar Z    = Pin * (MW / 1000.0) / (rho1 * constant::R * T);
    const scalar Re   = G * D / mu;                        // the same at every section
    const scalar relRough = eps / D;

    const std::string modelName = dict->lookupWordOrDefault("model", operDict->lookupWordOrDefault("model", "Churchill"));
    FrictionFactorCorrelation::registerBuiltins();
    scalar f;
    {
        auto corr = FrictionFactorCorrelation::New(modelName);
        FrictionContext fc;  fc.Re = Re;  fc.relRough = relRough;
        f = corr->evaluate(fc).f;
    }
    const int regimeCode = Re < Re_laminar ? 0 : (Re < Re_turb ? 1 : 2);
    const char* regime = regimeCode == 0 ? "laminar" : (regimeCode == 1 ? "transition" : "turbulent");
    if (regimeCode == 1)
    {
        std::ostringstream m;
        m << "Re = " << std::fixed << std::setprecision(0) << Re << " lies in the laminar-turbulent transition band; f = "
          << std::setprecision(5) << f << " is an interpolation, not a prediction (see the liquid line's note).";
        if (AdvisoryLog::instance().addAnnouncedOnce("pipeTransition:" + unitName, "validity", "warning", locus, m.str()))
            std::cerr << "[pipe] " << locus << ": " << m.str() << "\n";
    }

    //  ---- the window, part 2: the isothermal choking limit -------------------
    const scalar Kfric = f * L / D + sumK;                 // the whole line's resistance, f L/D + SUM K
    const scalar cG2   = c * G * G;
    const scalar Pch   = G * std::sqrt(c);                 // P at which u = sqrt(c): dP/dL -> infinity
    const scalar M1    = Pch / Pin;                        // isothermal Mach number at the inlet, u1/sqrt(c)
    if (M1 >= 1.0)
        throw std::runtime_error(locus + ": gas line REFUSED -- the inlet is at or beyond the isothermal sonic limit: P_in = "
            + std::to_string(Pin) + " Pa <= G sqrt(c) = " + std::to_string(Pch) + " Pa (isothermal Mach number "
            + std::to_string(M1) + " >= 1).  The flow is choked at the entrance: a larger D, a lower flow or a higher inlet pressure is needed.");
    // the longest line the inlet state can carry: the exact equation at P2 = Pch
    const scalar KfricMax = (Pin * Pin - Pch * Pch) / cG2 - 2.0 * std::log(Pin / Pch);
    const scalar Lmax = (KfricMax - sumK) * D / f;          // f held (Re does not change along the line)
    if (Kfric >= KfricMax)
        throw std::runtime_error(locus + ": gas line REFUSED -- the line is choked.  f L/D + SUM K = " + std::to_string(Kfric)
            + " exceeds the " + std::to_string(KfricMax) + " that brings the outlet to the isothermal sonic limit P2 = G sqrt(c) = "
            + std::to_string(Pch) + " Pa, i.e. L = " + std::to_string(L) + " m > L_max = " + std::to_string(Lmax)
            + " m at this flow.  The steady isothermal equation has no solution beyond it: shorten the line, enlarge D or lower the flow.");

    //  ---- the exact solution: bracketed Newton on g(P2) = 0 -------------------
    //  g(P2) = P1^2 - P2^2 - cG^2 [Kfric + 2 ln(P1/P2)];  g' = -2 (P2^2 - cG^2)/P2 < 0 for P2 > Pch,
    //  so g is monotone on [Pch, P1] with g(P1) <= 0 < g(Pch): one root, bracketed.
    auto g  = [&](scalar P2) { return Pin * Pin - P2 * P2 - cG2 * (Kfric + 2.0 * std::log(Pin / P2)); };
    auto dg = [&](scalar P2) { return -2.0 * (P2 * P2 - cG2) / P2; };
    const scalar P2mean = std::sqrt(Pin * Pin - cG2 * Kfric);          // mean-density shortcut (closed form)
    scalar lo = Pch, hi = Pin, P2 = std::min(hi, std::max(lo, P2mean));
    int iters = 0;
    for (; iters < 100; ++iters)
    {
        const scalar gv = g(P2);
        if (gv > 0.0) lo = P2; else hi = P2;
        if (std::fabs(gv) <= 1.0e-14 * Pin * Pin) break;
        scalar Pn = P2 - gv / dg(P2);
        if (!(Pn > lo && Pn < hi)) Pn = 0.5 * (lo + hi);
        if (std::fabs(Pn - P2) <= 1.0e-15 * Pin) { P2 = Pn; ++iters; break; }
        P2 = Pn;
    }
    if (!std::isfinite(P2) || P2 <= Pch || P2 > Pin)
        throw std::runtime_error(locus + ": gas line -- the outlet-pressure iteration did not converge inside [G sqrt(c), P_in].");

    const scalar dP      = Pin - P2;
    const scalar dPmean  = Pin - P2mean;
    const scalar rho2    = P2 / c;
    const scalar u1      = G / rho1, u2 = G / rho2;
    const scalar M2      = Pch / P2;
    const scalar meanErr = (P2mean - P2) / P2;             // outlet-pressure error of the shortcut (relative to the exact P2)
    const scalar dropFrac = dP / Pin;
    //  A flag level, not a derived bound: the heat the wall would have to supply to hold T constant grows with u^2.
    if (dropFrac > 0.4)
    {
        std::ostringstream m;
        m << "the pressure falls by " << std::fixed << std::setprecision(1) << 100.0 * dropFrac << " % of the inlet pressure (outlet isothermal Mach "
          << std::setprecision(2) << M2 << "): a real gas line expands and cools or heats through the wall, so the isothermal assumption is"
             " weak here -- adiabatic and Joule-Thomson effects are not modelled.";
        if (AdvisoryLog::instance().addAnnouncedOnce("pipeGasDrop:" + unitName, "validity", "warning", locus, m.str()))
            std::cerr << "[pipe] " << locus << ": " << m.str() << "\n";
    }

    if (verbosity >= 2)
    {
        std::cout << "\n==============================  Pipe Result (GAS LINE)  =============\n"
                  << "  Model:           steady isothermal compressible flow, horizontal, constant area\n"
                  << "                   (adiabatic and Joule-Thomson effects are not modelled; Z held at its inlet value)\n"
                  << "  Friction model:  " << modelName << "   (" << regime << ")   Re = " << std::fixed << std::setprecision(1) << Re
                  << "  (same at every section: mu depends on T only)\n"
                  << "  Geometry:        D = " << std::setprecision(4) << D << " m   L = " << std::setprecision(2) << L
                  << " m   eps/D = " << std::scientific << std::setprecision(3) << relRough << "   Sum K = " << std::fixed << std::setprecision(2) << sumK << "\n"
                  << "  Gas (inlet):     rho = " << std::setprecision(4) << rho1 << " kg/m3   Z = " << std::setprecision(5) << Z
                  << "   mu = " << std::scientific << std::setprecision(4) << mu << " Pa.s  (thermoPackage vapour density, gas viscosity"
                  << (regimeWords.empty() ? "" : "; inlet " + regimeWords) << ")\n"
                  << "  Flow:            mdot = " << std::setprecision(4) << mdot << " kg/s   G = " << std::fixed << std::setprecision(3) << G
                  << " kg/(m2 s)   u_in = " << u1 << " m/s   u_out = " << u2 << " m/s\n"
                  << "  Friction factor: f_Darcy = " << std::setprecision(6) << f << "   f L/D + Sum K = " << std::setprecision(4) << Kfric << "\n"
                  << "  Window:          P_choke = G sqrt(c) = " << std::setprecision(1) << Pch << " Pa   Ma_T(in) = " << std::setprecision(4) << M1
                  << "   Ma_T(out) = " << M2 << "   L_max = " << std::setprecision(2) << Lmax << " m\n"
                  << "  P_out (exact):   " << std::setprecision(6) << P2 * 1.0e-5 << " bar   dP = " << dP * 1.0e-5 << " bar   <- RESULT (" << iters << " Newton steps)\n"
                  << "  P_out (mean rho):" << std::setprecision(6) << P2mean * 1.0e-5 << " bar   dP = " << dPmean * 1.0e-5
                  << " bar   (shortcut error in P_out " << std::scientific << std::setprecision(2) << meanErr
                  << ";  dP error " << std::fixed << std::setprecision(2) << 100.0 * (dPmean - dP) / dP << " %)\n"
                  << "=====================================================================\n\n";
    }

    produced_.clear();
    ProcessStream out;
    out.name = "out";  out.F = F;  out.T = T;  out.P = P2;  out.z = z;  out.vf = 1.0;
    produced_.push_back(out);

    kpis_.clear();
    kpis_["deltaP"] = dP;                kpis_["P_in"] = Pin;              kpis_["P_out"] = P2;
    kpis_["velocity"] = u1;              kpis_["velocity_out"] = u2;       kpis_["reynolds"] = Re;
    publishFriction(kpis_, f);           kpis_["regime"] = static_cast<scalar>(regimeCode);
    kpis_["density"] = rho1;             kpis_["viscosity"] = mu;          kpis_["compressibilityZ"] = Z;
    kpis_["gasLine"] = 1.0;
    kpis_["massFlux"] = G;               kpis_["P_choke"] = Pch;           kpis_["L_max"] = Lmax;
    kpis_["machIsothermal_in"] = M1;     kpis_["machIsothermal_out"] = M2;
    kpis_["P_out_meanDensity"] = P2mean; kpis_["deltaP_meanDensity"] = dPmean;
    kpis_["meanDensityError_P_out"] = meanErr;
    kpis_["F"] = F;
    return 0;
}

} // namespace Choupo
