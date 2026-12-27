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

#include "ShellTubeHX.H"
#include "thermo/PropertyDomainError.H"
#include "thermo/LiquidPropertyDoor.H"
#include "MaterialLimits.H"

#include "thermo/utility/UtilityCatalogue.H"
#include "thermo/ThermoPackage.H"
#include "core/Advisory.H"
#include "core/RegistryRefusal.H"
#include "unitOperations/heatTransfer/htc/HeatTransferCorrelation.H"
#include "unitOperations/heatTransfer/htc/ShellTubeDesign.H"
#include "unitOperations/heatTransfer/htc/PhaseChangeHTC.H"
#include "unitOperations/heatTransfer/htc/Thermosiphon.H"
#include "thermo/SaturationCurves.H"
#include "unitOperations/flash/StreamEquilibrium.H"

#include <functional>
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <iostream>
#include <limits>
#include <memory>
#include <sstream>
#include <stdexcept>

namespace Choupo {

namespace {

//  THE ONE RECORD.  Every route below ends here, so the shell weight, the
//  five declared units and the field names have one home whichever way the
//  area was arrived at.
EquipmentSizing exchangerRecord(const std::string& unitName,
    scalar Q_kW, scalar U, scalar LMTD, scalar A, scalar pressureDesign,
    const Material& material, const std::string& basis,
    const std::string& equipmentTag = std::string())
{
    const scalar weight = ShellTubeHX::bundleWeight(A, material);

    EquipmentSizing d;
    d.unitName       = unitName;
    d.equipmentType  = "shellTubeHX";
    d.equipmentTag   = equipmentTag;
    d.material       = material.name;
    d.basis          = basis;
    //  THE RECORD'S PRESSURE RATING (DEV.md 4c C86).  Every exchanger route
    //  ends in this record, so the one comparison here reaches all four of
    //  them and the column's condenser and reboiler -- which published a
    //  `pressureDesign` and compared it with nothing until C86.
    materialLimits::pressure("shellTubeHX '" + d.itemId() + "'", material,
                             pressureDesign);
    d.set("Q_kW",           Q_kW,           "kW");
    //  `W/m2/K`, NOT `W/(m2.K)` -- THE ONE SPELLING THE GRAMMAR CAN CARRY.
    //  Both name the same unit in `core/Units.cpp` at the same factor 1.0, so
    //  no number moves; but `(` and `)` are not word characters, so the
    //  tokenizer hands the parser `W/` and stops.  Until 2026-09-07 every
    //  heat-exchanger specification sheet therefore carried a `U` line that
    //  Choupo's OWN `Dictionary` refuses -- under a header saying "It is a
    //  Choupo dictionary: every value carries the unit it is in, named as the
    //  dict grammar names it".  `docs/ai/dict-syntax.md` states the rule in
    //  those words already ("the one parseable spelling -- forms like
    //  W/(m2.K) never survive the tokenizer"); this file had not read it.
    //  Found by the FIRST reader of a sheet, which is what
    //  `check_design_sheet`'s own blind-spot list said would find it.
    d.set("U",              U,              "W/m2/K");
    d.set("LMTD",           LMTD,           "K");
    d.set("A",              A,              "m2");
    d.set("pressureDesign", pressureDesign, "bar");
    d.set("weight",         weight,         "kg");
    //  THE TAG IS THE CALLER'S.  A heater realises one exchanger and passes
    //  none; `ColumnSize` passes `condenser` / `reboiler`, because naming the
    //  item is the CALLER's fact and not this rule's.  It is stamped above,
    //  not on the record handed back, so the rating line names the item.
    return d;
}

//  A = Q / (U · LMTD).  Q in W; U·LMTD also in W/m².
scalar areaFromDuty(scalar Q_kW, scalar U, scalar LMTD)
{
    if (U <= 0.0 || LMTD <= 0.0)
        throw std::runtime_error("ShellTubeHX: U and LMTD must be > 0");
    return std::abs(Q_kW) * 1000.0 / (U * LMTD);   // m²
}

//  The counter-current LMTD of two POSITIVE terminal differences.  ONE home
//  for routes 2 and 4 (the equal-ends limit is the difference itself).
scalar counterCurrentLMTD(scalar dT1, scalar dT2)
{
    return (std::abs(dT1 - dT2) < 1.0e-9 * std::max(dT1, dT2))
        ? dT1 : (dT1 - dT2) / std::log(dT1 / dT2);
}

//  The temperature-cross refusal of a utility-served exchanger (routes 2, 4).
[[noreturn]] void refuseCross(const std::string& unitName,
    const std::string& uName, bool cooling, scalar Tpi, scalar Tpo,
    const Utility& ut, scalar dT1, scalar dT2)
{
    char b[480];
    std::snprintf(b, sizeof(b),
        "ShellTubeHX: unit '%s' cannot be served by utility '%s':"
        " a %s duty with the process going %.2f -> %.2f K and the"
        " utility %.2f -> %.2f K gives terminal differences %.2f K"
        " and %.2f K -- a temperature cross.  Name a %s utility.",
        unitName.c_str(), uName.c_str(),
        cooling ? "cooling" : "heating",
        static_cast<double>(Tpi), static_cast<double>(Tpo),
        static_cast<double>(ut.T_in), static_cast<double>(ut.T_out),
        static_cast<double>(dT1), static_cast<double>(dT2),
        cooling ? "colder" : "hotter");
    throw std::runtime_error(b);
}


// ===========================================================================
//  ROUTE 4 -- THE DETAILED DESIGN (2026-10-07, DEV.md 4c C48)
// ===========================================================================
//
//  A = Q/(U*LMTD) with an AUTHOR-SET U is a first estimate, not a design: it
//  has no tubes, no shell, no film coefficients, no fouling and no pressure
//  drop, and the U it rests on is a number typed beside the duty.  A
//  `design { method Kern; ... }` block in the designRules asks for the
//  design instead: the bundle the author chose (tube OD/ID/length, pitch,
//  pattern, passes, baffle spacing as a fraction of the shell ID), the
//  fouling the author declares per side, and the number of tubes SOLVED so
//  that
//
//          U_dirty(N) * F * LMTD * pi d_o L N  >=  |Q|
//
//  with U computed from the two films, the wall and the fouling -- the films
//  from the SAME kernel the two-stream unit rates and designs with
//  (`htc/ShellTubeDesign`).  The area the design INSTALLS is the area that
//  is costed.
//
//  WHERE EACH FLUID'S PROPERTIES COME FROM, stated because it is a choice:
//    * the PROCESS side is priced by the case's own package (`thermoForPost`)
//      at the MEAN of its terminal temperatures, its INLET pressure and its
//      inlet composition -- density on the package's phase route (SRK for a
//      gas here), heat capacity as the derivative of the package's own
//      enthalpy (the surface the duty was priced on), viscosity and
//      conductivity from the package's declared `transport {}` models;
//    * the UTILITY side by the system the utility's OWN record declares
//      (`thermophysicalSystem {}` in data/standards/utilities/<name>.dat) at
//      the mean of its supply and return temperatures and its header
//      pressure; its mass flow is |Q| / dutyPerKg, the record's own datum;
//    * a utility that BOILS or CONDENSES (refrigerant, steam) has no
//      single-phase film: its coefficient must be DECLARED
//      (`utilitySideFilm`), and no utility-side pressure drop is computed.
//
//  A CONDENSING PROCESS SIDE (an outlet that is two-phase on a cooling duty)
//  is not a single-phase film, and it is NOT priced as one silently: the
//  film is evaluated on the GAS that leaves -- the outlet's own equilibrium
//  vapour, at the outlet temperature, carrying only the vapour's mass flow,
//  which is the smallest gas flow on the path -- and the condensate film,
//  whose coefficient is higher, is not credited.  So the design is on the
//  SAFE side (it over-sizes), and it says so on the sheet and in the
//  caveats.  Its pressure drop is taken on the INLET, the whole flow priced
//  as the inlet's gas (the largest volumetric flow on the path); a
//  two-phase pressure drop is not modelled.  A side that BOILS on a heating
//  duty, or condenses totally, is refused by name.
namespace design {

using shellTubeDesign::SideFluid;

struct FluidState
{
    std::string label;      // what the sheet calls it
    scalar      T = 0.0, P = 0.0;
    sVector     z;
    scalar      mdot = 0.0; // kg/s
    bool        vapour = true;
};

scalar meanMolarMass(const ThermoPackage& tp, const sVector& z)
{
    scalar M = 0.0;
    for (std::size_t i = 0; i < tp.n() && i < z.size(); ++i)
        if (z[i] > 0.0) M += z[i] * tp.comp(i).MW();
    return M;                                            // kg/kmol
}

//  Price one fluid state into the kernel's `SideFluid`.  Every property is
//  checked finite and positive; a package that cannot supply one REFUSES,
//  naming the property, the state and the package slot that supplies it.
SideFluid price(const ThermoPackage& tp, const FluidState& s, bool heating,
                const std::string& who)
{
    SideFluid f;
    f.mdot = s.mdot;
    f.heating = heating;
    const DensityPhase ph = s.vapour ? DensityPhase::Vapour : DensityPhase::Liquid;
    auto need = [&](const char* what, scalar v, const char* remedy)
    {
        if (!std::isfinite(v) || !(v > 0.0))
        {
            char b[200];
            std::snprintf(b, sizeof(b), " at %.2f K, %.6g bar", static_cast<double>(s.T),
                          static_cast<double>(s.P * 1.0e-5));
            throw std::runtime_error(who + ": the " + s.label + " (" +
                (s.vapour ? "gas" : "liquid") + b + ") has no usable " + what
                + ".  " + remedy);
        }
        return v;
    };
    try
    {
        f.rho = need("density", ph == DensityPhase::Liquid
            ? liquidProperty::evaluate(tp, liquidProperty::Property::density, s.T, s.P, s.z, liquidProperty::Consumer{"sizing.shellTubeHX", who}).value
            : tp.density(s.T, s.P, s.z, ph),
            "The package's phase-density route returned nothing usable.");
        f.mu = need("viscosity", s.vapour ? tp.viscosityGas(s.T, s.z)
                                          : liquidProperty::evaluate(tp, liquidProperty::Property::viscosity, s.T, s.P, s.z, liquidProperty::Consumer{"sizing.shellTubeHX", who}).value,
            "Declare a viscosity model in the package's `transport {}`.");
        f.lambda = need("thermal conductivity",
            s.vapour ? tp.thermalConductivityGas(s.T, s.z)
                     : liquidProperty::evaluate(tp, liquidProperty::Property::thermalConductivity, s.T, s.P, s.z, liquidProperty::Consumer{"sizing.shellTubeHX", who}).value,
            "Declare a conductivity model in the package's `transport {}`.");
        //  The heat capacity is the derivative of the package's OWN enthalpy
        //  at the state, on the declared phase -- the surface the duty itself
        //  was priced on -- by a central difference of +-0.05 K.
        const scalar vf = s.vapour ? 1.0 : 0.0, dT = 0.05;
        const scalar cpMol = (tp.H_stream_formation(s.T + dT, s.P, vf, s.z)
                            - tp.H_stream_formation(s.T - dT, s.P, vf, s.z))
                           / (2.0 * dT);                     // J/(mol K)
        const scalar M = meanMolarMass(tp, s.z);              // kg/kmol = g/mol
        f.cp = need("heat capacity", cpMol / (M / 1000.0),
            "The package cannot price this state's enthalpy.");
    }
    catch (const std::exception& e)
    {
        rethrowHardRefusal();   // C398 TG-01: a hard refusal is never a number
        const std::string m = e.what();
        if (m.rfind(who, 0) == 0) throw;
        throw std::runtime_error(who + ": pricing the " + s.label + " failed: "
            + m);
    }
    return f;
}

enum class Phase { Vapour, Liquid, TwoPhase };
Phase phaseOf(const ProcessStream& s)
{
    if (s.vf >= 1.0 - 1.0e-9) return Phase::Vapour;
    if (s.vf <= 1.0e-9)       return Phase::Liquid;
    return Phase::TwoPhase;
}

//  The equilibrium vapour a stream carries at its own (T, P, z): the one
//  home of a stream's split (`flashState::equilibriumAt`).
FlashSolution vapourOf(const ThermoPackage& tp, const ProcessStream& s,
                       const std::string& who)
{
    auto fs = flashState::equilibriumAt(s.T, s.P, s.z, false, s.vf, tp,
                                        who, "design");
    if (!fs || !(fs->V_over_F > 1.0e-9) || fs->y.size() != tp.n())
        throw std::runtime_error(who + ": stream '" + s.name + "' is carried"
            " two-phase but its equilibrium at its own state has no vapour the"
            " design could put a gas film on.");
    return *fs;
}

//  The process-side states: the one the FILM is evaluated on, and the one
//  the PRESSURE DROP is.  Equal for a single-phase side.
struct ProcessSide
{
    FluidState film, hydraulic;
    bool       condensing = false;
    std::string note;        // the sentence the basis carries
};

ProcessSide processSide(const ThermoPackage& tp, const ProcessStream& in,
                        const ProcessStream& out, bool cooling,
                        const std::string& label, const std::string& who)
{
    ProcessSide p;
    const Phase pi = phaseOf(in), po = phaseOf(out);
    const scalar Min = meanMolarMass(tp, in.z);
    const scalar mdot = in.F * Min;                     // kmol/s x kg/kmol
    if (pi == po && pi != Phase::TwoPhase)
    {
        FluidState s;
        s.label = label;
        s.T = 0.5 * (in.T + out.T);  s.P = in.P;  s.z = in.z;
        s.mdot = mdot;  s.vapour = (pi == Phase::Vapour);
        p.film = p.hydraulic = s;
        p.note = label + " single-phase " + (s.vapour ? "gas" : "liquid")
               + ", properties at the mean of its terminal temperatures, its"
                 " inlet pressure and composition";
        return p;
    }
    if (!cooling)
        throw std::runtime_error(who + ": the " + label + " changes phase on a"
            " HEATING duty (" + in.name + " -> " + out.name + ") -- a boiling"
            " film is not modelled by this design route.  Size it on a declared"
            " `U` (`U <W/m2/K>; utility <name>;`) instead.");
    if (po != Phase::TwoPhase)
        throw std::runtime_error(who + ": the " + label + " leaves "
            + (po == Phase::Liquid ? std::string("totally condensed")
                                   : std::string("as a gas from a two-phase inlet"))
            + " -- this design route puts a gas film on the vapour that LEAVES,"
              " and there is none to put it on.  A total condenser needs a"
              " condensation film model; size it on a declared `U` instead.");
    p.condensing = true;
    //  FILM: the outlet's own equilibrium vapour, its mass flow only.
    const FlashSolution fo = vapourOf(tp, out, who);
    FluidState f;
    f.label = label + " outlet gas";
    f.T = out.T;  f.P = out.P;  f.z = fo.y;
    f.mdot = out.F * fo.V_over_F * meanMolarMass(tp, fo.y);
    f.vapour = true;
    p.film = f;
    //  PRESSURE DROP: the whole inlet flow, priced as the inlet's gas.
    FluidState h;
    h.label = label + " inlet (whole flow as gas)";
    h.T = in.T;  h.P = in.P;  h.vapour = true;  h.mdot = mdot;
    h.z = (pi == Phase::Vapour) ? in.z : vapourOf(tp, in, who).y;
    p.hydraulic = h;
    char b[400];
    std::snprintf(b, sizeof(b),
        "%s CONDENSES (vapour fraction %.4f -> %.4f): its film is the GAS film"
        " of the outlet's own equilibrium vapour at %.2f K carrying %.4g kg/s"
        " of the %.4g kg/s -- the condensate film, whose coefficient is"
        " higher, is not credited, so this OVER-SIZES; its pressure drop is"
        " the whole inlet flow priced as gas (a two-phase dP is not modelled)",
        label.c_str(), static_cast<double>(in.vf), static_cast<double>(out.vf),
        static_cast<double>(out.T), static_cast<double>(f.mdot),
        static_cast<double>(mdot));
    p.note = b;
    return p;
}

std::unique_ptr<HeatTransferCorrelation> correlation(const DictPtr& dg,
    const char* block, const std::string& who)
{
    if (!dg->found(block))
        throw std::runtime_error(who + ": `design {}` declares no `" + block
            + " { model <name>; }` -- the film correlation of that side is the"
              " designer's choice and is not defaulted.  Registered:"
            + [] { std::string s; for (const auto& t :
                   HeatTransferCorrelation::availableTypes()) s += " " + t;
                   return s; }());
    auto sd = dg->subDict(block);
    auto c = HeatTransferCorrelation::New(sd->lookupWord("model"));
    c->readParameters(sd);
    return c;
}

std::vector<EquipmentSizing> run(const std::string& unitName, scalar Q_kW,
    const SimulationResult& result, const Material& material,
    const DictPtr& designRules,
    const ShellTubeHX::PhaseChangeProcess* phaseChange = nullptr,
    const std::string& equipmentTag = std::string());

} // namespace design

} // namespace


//  THREE ROUTES TO AN AREA -- and a fourth, the DESIGN (`design {}`, C48,
//  above), checked first -- and the designRules say which (2026-10-07,
//  DEV.md 4c C44).  The question each route answers is "which temperatures
//  does this exchanger work across, and who knows them?" -- and a number the
//  RUN already knows must not be typed again beside it, because a typed copy
//  stands still while the flowsheet moves (re-tune a compressor and the
//  intercooler's inlet moves; a typed LMTD does not).
//
//    1. `U` + `LMTD` declared            -> A = Q/(U*LMTD), both author-set.
//       The original route, unchanged: every case that declares both is
//       sized exactly as before.
//    2. `U` + `utility <name>` declared  -> the LMTD is COMPUTED, counter-
//       current, from the unit's own published `T_in`/`T_out` and the
//       utility record's delivery/return temperatures
//       (data/standards/utilities/<name>.dat).  The process side is the
//       run's; the utility is the author's choice, NAMED, never typed as a
//       temperature.  Declaring `LMTD` as well REFUSES: two homes for one
//       number.  The LMTD is on TERMINAL temperatures, so a process side
//       that condenses along the way is approximated, and the basis says so.
//    3. none of `U`, `LMTD`, `utility`   -> a RATED exchanger: the unit
//       already has an area (a `heatExchanger` declares one and publishes
//       `area`, `U` and `LMTD`), so the sizer passes it through, as the
//       compressor sizer passes the shaft power.  A unit that publishes no
//       area refuses, naming the two declarations that would size it.
//
//  NOT closed here, named: a rated exchanger whose postDict ALSO declares
//  `U` + `LMTD` (route 1) is sized on the author's numbers and not on its
//  own area -- two homes for the area, which no gate reads.  Refusing that
//  would move the goldens of every case that has it; it is left as found.
std::vector<EquipmentSizing> ShellTubeHX::size(const std::string& unitName,
    const SimulationResult& result,
    const Material&         material,
    const DictPtr&          designRules) const
{
    std::vector<EquipmentSizing> items =
        sizeRoutes(unitName, result, material, designRules);
    //  TWO SIDES, TWO DESIGN PRESSURES (C645).  Published only when declared,
    //  so every other sheet is what it was; the relief valve of one side is
    //  set at that side's own.
    const bool tube  = designRules->found("pressureDesignTube");
    const bool shell = designRules->found("pressureDesignShell");
    if (!tube && !shell) return items;
    const std::string who = "ShellTubeHX: unit '" + unitName + "'";
    if (tube != shell)
        throw std::runtime_error(who + " declares `pressureDesign"
            + std::string(tube ? "Tube" : "Shell") + "` and not `pressureDesign"
            + (tube ? "Shell" : "Tube") + "`.  The two sides are declared"
              " together, or neither is and `pressureDesign` is the pressure of"
              " both.");
    const scalar Pt = designRules->lookupScalarIn("pressureDesignTube", Dims::pressure, "bar");
    const scalar Ps = designRules->lookupScalarIn("pressureDesignShell", Dims::pressure, "bar");
    const scalar P  = designRules->lookupScalarIn("pressureDesign", Dims::pressure, "bar");
    if (!(Pt > 0.0) || !(Ps > 0.0)
        || std::abs(std::max(Pt, Ps) - P) > 1.0e-9 * P)
    {
        std::ostringstream m;
        m << who << ": `pressureDesign` " << P << " bar is not the larger of"
          << " `pressureDesignTube` " << Pt << " bar and `pressureDesignShell` "
          << Ps << " bar.  It is the pressure the exchanger is rated and costed"
             " on, so it is the larger of its two sides.";
        throw std::runtime_error(m.str());
    }
    for (auto& d : items)
    {
        d.set("pressureDesignTube",  Pt, "bar");
        d.set("pressureDesignShell", Ps, "bar");
    }
    return items;
}

std::vector<EquipmentSizing> ShellTubeHX::sizeRoutes(const std::string& unitName,
    const SimulationResult& result,
    const Material&         material,
    const DictPtr&          designRules) const
{
    auto kpiIt = result.kpis.find(unitName);
    if (kpiIt == result.kpis.end())
        throw std::runtime_error("ShellTubeHX: unit '" + unitName
            + "' has no KPIs in the simulation result");
    const auto& k = kpiIt->second;

    // Q in kW from heater KPIs.
    auto q_it = k.find("Q_kW");
    if (q_it == k.end())
        throw std::runtime_error("ShellTubeHX: unit '" + unitName
            + "' has no 'Q_kW' KPI — is it a Heater?");
    const scalar Q_kW = q_it->second;

    const bool hasU       = designRules->found("U");
    const bool hasLMTD    = designRules->found("LMTD");
    const bool hasUtility = designRules->found("utility");

    //  ---- route 4: the DETAILED design (C48) -- U is a RESULT ------------
    if (designRules->found("design"))
    {
        const std::string twoHomes = typedBesideDesign(
            "ShellTubeHX: unit '" + unitName + "'", designRules);
        if (!twoHomes.empty()) throw std::runtime_error(twoHomes);
        return design::run(unitName, Q_kW, result, material, designRules);
    }

    //  ---- route 1: both author-set (the original) ------------------------
    if (!hasUtility && (hasU || hasLMTD))
        return { sizeFromDuty(unitName, Q_kW, material, designRules) };

    //  ---- route 2: U author-set, LMTD from the run and a named utility ----
    if (hasUtility)
    {
        const std::string uName = designRules->lookupWord("utility");
        if (hasLMTD)
            throw std::runtime_error("ShellTubeHX: unit '" + unitName
                + "' declares BOTH `utility " + uName + ";` and `LMTD`.\n"
                "  The utility exists to COMPUTE the LMTD from the unit's own"
                " inlet/outlet temperatures; a typed LMTD beside it\n"
                "  is a second home for one number, and the two would disagree"
                " the first time the flowsheet moved.\n"
                "  Delete one of them: `utility` to let the run decide the"
                " temperatures, `LMTD` to declare the difference yourself.");
        if (!hasU)
            throw std::runtime_error("ShellTubeHX: unit '" + unitName
                + "' declares `utility " + uName + ";` but no `U`.  The"
                " utility fixes the temperature difference; the overall\n"
                "  coefficient is still the author's design assumption --"
                " declare `U <W/m2/K>;` in the same designRules.");
        const Utility& ut = UtilityCatalogue::byName(uName);
        auto tIn  = k.find("T_in");
        auto tOut = k.find("T_out");
        if (tIn == k.end() || tOut == k.end())
            throw std::runtime_error("ShellTubeHX: unit '" + unitName
                + "' publishes no `T_in`/`T_out` KPI, so the LMTD against"
                " utility '" + uName + "' cannot be computed.\n"
                "  Declare `LMTD <K>;` instead of `utility`, which makes the"
                " temperature difference the author's assumption.");
        const scalar Tpi = tIn->second, Tpo = tOut->second;
        const bool cooling = Q_kW < 0.0;
        //  Counter-current terminal differences, each signed so that a
        //  feasible exchanger has both positive: the process end that meets
        //  the utility's RETURN, and the end that meets its DELIVERY.
        const scalar dT1 = cooling ? Tpi - ut.T_out : ut.T_out - Tpi;
        const scalar dT2 = cooling ? Tpo - ut.T_in  : ut.T_in  - Tpo;
        if (dT1 <= 0.0 || dT2 <= 0.0)
            refuseCross(unitName, uName, cooling, Tpi, Tpo, ut, dT1, dT2);
        const scalar LMTD = counterCurrentLMTD(dT1, dT2);
        const scalar U = designRules->lookupScalar("U");
        const scalar pressureDesign = designRules->lookupScalarIn("pressureDesign", Dims::pressure, "bar");
        char line[320];
        std::snprintf(line, sizeof(line),
            "  [basis] shellTubeHX '%s': LMTD %.6g K computed against utility"
            " %s (process %.2f -> %.2f K, utility %.2f -> %.2f K)\n",
            unitName.c_str(), static_cast<double>(LMTD), uName.c_str(),
            static_cast<double>(Tpi), static_cast<double>(Tpo),
            static_cast<double>(ut.T_in), static_cast<double>(ut.T_out));
        std::cout << line;
        return { exchangerRecord(unitName, Q_kW, U, LMTD,
                                 areaFromDuty(Q_kW, U, LMTD), pressureDesign,
                                 material,
            "A = Q/(U*LMTD), U author-set; LMTD counter-current on terminal"
            " temperatures, from the unit's own T_in/T_out and utility "
            + uName + "'s T_in/T_out") };
    }

    //  ---- route 3: a RATED exchanger, its own area passed through --------
    auto aIt = k.find("area");
    if (aIt == k.end())
        throw std::runtime_error("ShellTubeHX: unit '" + unitName
            + "' declares no `U`, `LMTD` or `utility` in its designRules and"
            " publishes no `area` of its own.\n"
            "  Declare either `U <W/m2/K>; LMTD <K>;` (both author-set) or"
            " `U <W/m2/K>; utility <name>;`\n"
            "  (the LMTD computed from the unit's temperatures and a utility"
            " record in data/standards/utilities/).");
    const scalar A = aIt->second;
    if (A <= 0.0)
        throw std::runtime_error("ShellTubeHX: unit '" + unitName
            + "' publishes a non-positive `area`; a rated exchanger cannot be"
              " passed through without one.");
    const scalar U    = k.count("U")    ? k.at("U")    : 0.0;
    const scalar LMTD = k.count("LMTD") ? k.at("LMTD") : 0.0;
    const scalar pressureDesign = designRules->lookupScalarIn("pressureDesign", Dims::pressure, "bar");
    return { exchangerRecord(unitName, Q_kW, U, LMTD, A, pressureDesign,
        material,
        "A = the unit's own rated area (pass-through); U and LMTD read from"
        " the unit, not declared") };
}


//  THE ONE SENTENCE for a typed U/LMTD beside a design (C48; shared with the
//  column's condenser and reboiler since C124).  `who` names the item.
std::string ShellTubeHX::typedBesideDesign(const std::string& who,
                                           const DictPtr& designRules)
{
    const bool hasU = designRules->found("U");
    const bool hasLMTD = designRules->found("LMTD");
    if (!designRules->found("design") || !(hasU || hasLMTD)) return {};
    return who + " declares a `design {}` block AND `"
        + std::string(hasU ? "U" : "LMTD") + "`.\n"
        "  The design COMPUTES the overall coefficient from the films,"
        " the wall and the fouling, and the LMTD from the terminal\n"
        "  temperatures; a typed value beside it is a second home for"
        " the same number.  Delete `U`/`LMTD`, or delete `design {}`\n"
        "  to size on the declared coefficient (A = Q/(U*LMTD)).";
}

//  THE COLUMN'S DOOR ONTO ROUTE 4 (C124): the same `design::run`, handed the
//  process side as data because the column has no ports for it.
EquipmentSizing ShellTubeHX::designPhaseChange(const std::string& unitName,
    scalar                    Q_kW,
    const PhaseChangeProcess& process,
    const SimulationResult&   result,
    const Material&           material,
    const DictPtr&            designRules,
    const std::string&        equipmentTag)
{
    const std::string twoHomes = typedBesideDesign(
        "ShellTubeHX: column '" + unitName + "' " + equipmentTag, designRules);
    if (!twoHomes.empty()) throw std::runtime_error(twoHomes);
    auto items = design::run(unitName, Q_kW, result, material, designRules,
                             &process, equipmentTag);
    return std::move(items.front());
}

//  THE ONE HOME of the exchanger weight rule, reachable by a sizer that
//  realises a tube bundle without being a heater (the multitubular reactor,
//  C69): empirical weight ~ 30 kg per m2 (TEMA shell + tubes mid-range), the
//  material factor scaling linearly with the density ratio (CS = 7850 kg/m3).
scalar ShellTubeHX::bundleWeight(scalar A, const Material& material)
{
    return 30.0 * A * (material.density / 7850.0);
}

EquipmentSizing ShellTubeHX::sizeFromDuty(const std::string& unitName,
    scalar                  Q_kW,
    const Material&         material,
    const DictPtr&          designRules,
    const std::string&      equipmentTag)
{
    const scalar U              = designRules->lookupScalar("U");        // W/(m²·K)
    const scalar LMTD           = designRules->lookupTemperatureDifference("LMTD");      // K
    const scalar pressureDesign = designRules->lookupScalarIn("pressureDesign", Dims::pressure, "bar");

    return exchangerRecord(unitName, Q_kW, U, LMTD, areaFromDuty(Q_kW, U, LMTD),
        pressureDesign, material, "A = Q/(U*LMTD) with U and LMTD author-set",
        equipmentTag);
}


// ===========================================================================
//  ROUTE 4, the body (see the block above `namespace design`).
// ===========================================================================
namespace {
namespace design {

using shellTubeDesign::TubeBundle;
using shellTubeDesign::Resistances;
using shellTubeDesign::TubeSideState;
using shellTubeDesign::ShellSideState;

// ---------------------------------------------------------------------------
//  THE PHASE-CHANGE PROCESS SIDE (2026-10-20, DEV.md 4c C124)
// ---------------------------------------------------------------------------
//
//  A column's condenser CONDENSES its process side and its reboiler BOILS
//  it, and neither is a single-phase film: the coefficient of a condensate
//  film or of a nucleate-boiling surface depends on the temperature
//  difference ACROSS THAT FILM, which depends on every other resistance in
//  series with it.  So the film is not a number evaluated once; it is the
//  root of one equation per tube count N, at the exchanger's MEAN flux:
//
//      q_film(dT) / (A_film/A_o)  =  (F LMTD - dT) * U_rest
//
//  U_rest the overall coefficient of everything BUT the phase-change film
//  (the other side's film, the wall, both foulings), on the outside area;
//  q_film(dT) the film's own flux at a film temperature difference dT --
//  increasing in dT (Nusselt: as dT^3/4; Rohsenow: as dT^3) while the right
//  side decreases, so the root is unique and is BRACKETED in (0, F LMTD).
//  That is the one wall temperature of the whole exchanger, the same
//  mean-condition posture as every Kern film here: no local integration.
//
//    * CONDENSATION: Nusselt (1916) laminar film (`htc/NusseltFilm`), on a
//      vertical tube (height = the tube length, either side) or on the
//      OUTSIDE of horizontal tubes, where the condensate of one tube falls
//      on the next: Nusselt's own result for a vertical tier of N tubes,
//      h_N = h_1 N^-1/4 (Incropera & DeWitt Ch. 10), evaluated at the
//      DEEPEST tier of the bundle (D_b / vertical pitch) -- the shorter outer
//      tiers condense better, so the design errs on the SAFE side.  Film
//      properties at T_film = T_sat - dT/2 from the case's package; h_fg the
//      package's own enthalpy difference between the vapour that enters and
//      the liquid that leaves, per kg.  Condensation INSIDE horizontal tubes
//      is a stratified/annular two-phase flow, not a falling film, and is
//      refused by name.
//    * BOILING: Rohsenow (1952) nucleate POOL boiling (`htc/Rohsenow`) on
//      the outside of the bundle -- a kettle -- with the case's surface-fluid
//      C_sf, Prandtl exponent s and their citation (no default: C_sf is
//      surface-finish laboratory data and the flux is +/-100 %), properties
//      of the saturated liquid at the pool temperature.  The resulting flux
//      is HELD UNDER the Zuber (1959) critical heat flux (`htc/ZuberCHF`):
//      above it the surface blankets in vapour, the wall temperature jumps
//      and the exchanger is not a reboiler any more, so a design there is
//      REFUSED, not announced.  In-tube boiling is flow boiling, a different
//      correlation, and is refused by name.
//    * BOILING, THE REDUCED-PRESSURE ROUTE (C565 slice 1): `model Mostinski;`
//      or `model Cooper;` (`htc/Mostinski`, `htc/Cooper`) need no C_sf --
//      only Pc, P and (Cooper) M and a roughness.  Both are h_nb = a q^n on
//      ONE plain tube, so the kettle's coefficient is built on them as
//      Palen (1988) does (Serth & Lestina 2014 eqs. 9.17-9.20, 9.24):
//
//          h_b = h_nb F_c F_b + h_nc          q = h_b dT_e
//
//      F_b the bundle convection factor (eq. 9.20), h_nc the DECLARED
//      liquid natural-convection coefficient, F_c the mixture factor of a
//      wide-boiling pool (Palen's F_m, eq. 9.17b, or Thome & Shakir's,
//      eq. 9.16), both functions of q -- so q is the root of one scalar
//      equation at each dT_e (`boilingFluxAt`).  The ceiling is Zuber's
//      times Palen's bundle factor phi_b (eq. 9.24), and the kettle's shell
//      is sized for vapour disengagement (`kettleVapourSpace`).  Rohsenow's
//      route above is untouched by any of it.
struct PcFilm
{
    //  ---- the reduced-pressure route (C565); `reduced` false = Rohsenow ----
    bool         reduced = false;
    std::string  modelName;
    scalar       Pc = 0.0;              // [Pa] pseudo-critical (sum z_i Pc_i)
    scalar       M = 0.0;               // [kg/kmol] mean molar mass
    scalar       Rp = 1.0;              // [um] Cooper's roughness
    bool         bundlePalen = false;   // F_b, h_nc and phi_b credited
    scalar       hnc = 0.0;             // [W/m2/K] declared natural convection
    std::string  mixture = "none";      // none | Palen | ThomeShakir
    scalar       BR = 0.0;              // [K] boiling range T_dew - T_bubble
    std::string  BRsource;              // "computed" | "declared"
    scalar       froth = 0.0;           // [m] froth allowance above the bundle

    //  ---- the vertical thermosiphon (C565 slice 2): Chen INSIDE the tubes ---
    bool         flow = false;
    scalar       mu_v = 0.0;            // [Pa.s] saturated vapour
    scalar       dTdPsat = 0.0;         // [K/Pa] slope of the bubble line
    scalar       Din = 0.0, Lin = 0.0;  // [m] inlet line ID, equivalent length
    scalar       Dex = 0.0, Lex = 0.0;  // [m] return line

    bool                             boiling = false;
    std::unique_ptr<PhaseChangeHTC>  model;          // NusseltFilm | Rohsenow
    std::unique_ptr<PhaseChangeHTC>  chf;            // ZuberCHF (boiling)
    const ThermoPackage*             tp = nullptr;
    std::string                      who;
    std::string                      orientation;    // condensation only
    scalar                           Tsat = 0.0;     // [K] condensing mean / pool T
    scalar                           P = 0.0;        // [Pa]
    sVector                          z;
    scalar                           hfg = 0.0;      // [J/kg]
    scalar                           rho_v = 0.0;    // [kg/m3]
    scalar                           sigma = 0.0;    // [N/m] (boiling)
    SideFluid                        sat;            // saturated liquid (boiling)
    scalar                           Csf = 0.0, sExp = 0.0;
    std::string                      citation;
};

//  The film at one temperature difference: its coefficient, its flux on its
//  OWN surface, and what produced them.
struct PcState
{
    scalar            dT = 0.0;      // dT_film (condensing) / dT_excess (boiling)
    scalar            h = 0.0;       // [W/m2/K] on the film's own surface
    scalar            q = 0.0;       // [W/m2]   on the film's own surface
    scalar            Tfilm = 0.0;   // [K] where the liquid was priced
    int               rows = 1;      // tubes per vertical tier (horizontal)
    SideFluid         liq;           // the liquid properties used
    PhaseChangeResult r;
    //  the reduced-pressure boiling route (C565): h = h_nb F_c F_b + h_nc
    scalar            h_nb = 0.0;    // [W/m2/K] single tube, pure (ideal) fluid
    scalar            F_b = 1.0;     // bundle convection factor
    scalar            F_c = 1.0;     // mixture correction factor
    //  the vertical thermosiphon (C565 slice 2): the loop and Chen's film
    thermosiphon::LoopResult loop;
    flowBoiling::ChenResult  chen;
    scalar            T_C = 0.0;         // [K] where boiling starts
    scalar            P_C = 0.0;         // [Pa] the pressure there
    scalar            dTmBoiling = 0.0;  // [K] driving force, boiling zone
    scalar            U_boiling = 0.0;   // [W/m2/K] outside area
    scalar            q_outside = 0.0;   // [W/m2] U_boiling dTmBoiling
    scalar            L_required = 0.0;  // [m] boiling length the duty needs
    scalar            Qdelivered = 0.0;  // [W] sensible + boiling zones
};

//  One side of the bundle: either a FILM the kernel computes from a fluid
//  and a correlation, or a coefficient the case DECLARED (a boiling or
//  condensing utility), which has no correlation and no pressure drop here,
//  or -- a column's condenser or reboiler (C124) -- a PHASE-CHANGE film,
//  which has no single-phase correlation and no pressure drop here either.
struct Side
{
    std::string  name;                 // "process", "utility <name>", stream
    bool         declaredFilm = false;
    scalar       hDeclared = 0.0;
    //  a CONDENSING UTILITY's film COMPUTED (C539): `declaredFilm` stays true
    //  for the search (no single-phase correlation, no pressure drop) and
    //  `hDeclared` is then the Nusselt film's own answer, not a typed number
    bool         utilityFilmComputed = false;
    SideFluid    film;                 // the state the film is evaluated on
    SideFluid    hydraulic;            // the state the dP is evaluated on
    scalar       Tprops = 0.0;         // the film state's temperature [K]
    std::unique_ptr<HeatTransferCorrelation> corr;
    std::unique_ptr<PcFilm>                  pc;   // a phase-change film (C124)
};

//  A single-phase film the kernel computes (neither declared nor a phase
//  change): the sides that have a correlation, a velocity and a dP.
bool singlePhase(const Side& s) { return !s.declaredFilm && !s.pc; }

//  PALEN'S BUNDLE CONVECTION FACTOR (Palen 1988; Serth & Lestina 2014
//  eq. 9.20): F_b = 1 + 0.1 [0.785 D_b / (C_1 (P_T/D_o)^2 D_o) - 1]^0.75,
//  C_1 = 1 square, 0.866 triangular.  A bundle so thin that the bracket
//  is not positive is credited nothing: F_b = 1.
scalar palenBundleFactor(const TubeBundle& b, scalar Db)
{
    const scalar C1 = b.triangular ? 0.866 : 1.0;
    const scalar pr = b.pitch / b.tubeOD;
    const scalar x = 0.785 * Db / (C1 * pr * pr * b.tubeOD) - 1.0;
    return x > 0.0 ? 1.0 + 0.1 * std::pow(x, 0.75) : 1.0;
}

//  THE MIXTURE FACTOR F_c of a wide-boiling pool at a flux q, on the ideal
//  coefficient h_id = a q^n (Serth & Lestina 2014 sec. 9.2.2):
//    Palen       F_m = 1 / (1 + 0.023 q^0.15 BR^0.75)              (9.17b)
//    ThomeShakir 1 / {1 + (BR h_id / q) [1 - exp(-q/(rho_l h_fg beta))]},
//                beta = 0.0003 m/s                                  (9.16)
scalar mixtureFactor(const PcFilm& f, scalar q, scalar h_id)
{
    if (f.mixture == "none" || !(f.BR > 0.0)) return 1.0;
    if (f.mixture == "Palen")
        return 1.0 / (1.0 + 0.023 * std::pow(q, 0.15) * std::pow(f.BR, 0.75));
    const scalar beta = 0.0003;                                   // m/s
    return 1.0 / (1.0 + (f.BR * h_id / q)
                        * (1.0 - std::exp(-q / (f.sat.rho * f.hfg * beta))));
}

//  The boiling flux of the reduced-pressure route at one wall superheat:
//  the root of q = dT (a q^n F_c(q) F_b + h_nc).  The right side grows
//  slower than q (n < 1, F_c falling), so the root is unique; bracketed.
void boilingFluxAt(const PcFilm& f, scalar Fb, PcState& s)
{
    const scalar a = s.r.a_q, n = s.r.n_q, dT = s.dT;
    s.q = nucleateFlux::root(a, n, dT, Fb, f.hnc,
        [&](scalar q, scalar h_id) { return mixtureFactor(f, q, h_id); });
    s.h_nb = a * std::pow(s.q, n);
    s.F_c = mixtureFactor(f, s.q, s.h_nb);
    s.F_b = Fb;
    s.h = s.q / dT;
}

//  The phase-change film at one dT, on its own surface.
PcState phaseChangeAt(const PcFilm& f, const TubeBundle& b, int rows, scalar dT,
                      scalar Fb = 1.0)
{
    PcState s;
    s.dT = dT;
    s.rows = rows;
    PhaseChangeContext c;
    c.gravity = 9.81;
    c.h_fg  = f.hfg;
    c.rho_v = f.rho_v;
    if (f.boiling)
    {
        s.Tfilm = f.Tsat;
        s.liq = f.sat;
        c.rho_l = f.sat.rho;  c.mu_l = f.sat.mu;  c.lambda_l = f.sat.lambda;
        c.cp_l = f.sat.cp;    c.sigma = f.sigma;
        c.dT_excess = dT;     c.C_sf = f.Csf;   c.n_exp = f.sExp;
        if (f.reduced)
        {
            c.P = f.P;  c.Pc = f.Pc;  c.molarMass = f.M;  c.roughness = f.Rp;
            c.wideBoilingFP = (f.mixture == "Palen" && f.BR > 0.0);
            s.r = f.model->evaluate(c);
            boilingFluxAt(f, Fb, s);
            return s;
        }
        s.r = f.model->evaluate(c);
        s.q = s.r.q_flux;
        s.h = s.q / dT;
        return s;
    }
    //  the condensate film's liquid, at the film temperature
    FluidState fl;
    fl.label = "condensate film";
    fl.T = f.Tsat - 0.5 * dT;  fl.P = f.P;  fl.z = f.z;  fl.vapour = false;
    s.Tfilm = fl.T;
    s.liq = price(*f.tp, fl, false, f.who);
    c.rho_l = s.liq.rho;  c.mu_l = s.liq.mu;  c.lambda_l = s.liq.lambda;
    c.cp_l = s.liq.cp;    c.dT_film = dT;
    c.orientation = f.orientation;
    c.charLength = (f.orientation == "horizontalTube") ? b.tubeOD : b.tubeLength;
    s.r = f.model->evaluate(c);
    s.h = s.r.h * std::pow(static_cast<scalar>(rows), -0.25);
    s.q = s.h * dT;
    return s;
}

//  The root of q_film(dT)/ratio = (dTm - dT) U_rest, bracketed in (0, dTm).
PcState solvePhaseChange(const PcFilm& f, const TubeBundle& b, bool inTubes,
                         scalar shellID, scalar Urest, scalar dTm)
{
    int rows = 1;
    if (!f.boiling && f.orientation == "horizontalTube")
    {
        const scalar Db = shellID - shellTubeDesign::shellClearance;
        const scalar pv = b.triangular ? std::sqrt(3.0) * b.pitch : b.pitch;
        rows = std::max(1, static_cast<int>(std::lround(Db / pv)));
    }
    const scalar ratio = inTubes ? b.tubeOD / b.tubeID : 1.0;   // A_o / A_film
    const scalar Fb = (f.boiling && f.bundlePalen)
        ? palenBundleFactor(b, shellID - shellTubeDesign::shellClearance) : 1.0;
    auto g = [&](scalar dT)
    { return phaseChangeAt(f, b, rows, dT, Fb).q / ratio - (dTm - dT) * Urest; };
    scalar lo = 0.0, hi = dTm;
    for (int it = 0; it < 200 && hi - lo > 1.0e-12 * dTm; ++it)
    {
        const scalar mid = 0.5 * (lo + hi);
        (g(mid) > 0.0 ? hi : lo) = mid;
    }
    return phaseChangeAt(f, b, rows, 0.5 * (lo + hi), Fb);
}

//  THE VERTICAL THERMOSIPHON at one tube count (C565 slice 2; `htc/
//  Thermosiphon.H`, Serth & Lestina 2014 sec. 10.5): the circulation loop
//  closed for its exit vapour fraction, then ONE boiling zone at the mean
//  vapour fraction x_e/2 -- Chen's coefficient at the one wall superheat
//  where its flux equals what the other resistances pass -- and the duty the
//  tube delivers: the sensible zone's (set by eq. 10.20) plus U dT_m on the
//  boiling length.  `Qdelivered` stays 0 when the loop does not circulate.
PcState thermosiphonAt(const PcFilm& f, const TubeBundle& b, int N, scalar Qw,
                       scalar dTm, const std::function<scalar(scalar)>& U_of)
{
    const scalar pi = 3.14159265358979323846;
    PcState s;
    s.Tfilm = f.Tsat;
    s.liq = f.sat;
    thermosiphon::LoopInput in;
    in.rhoL = f.sat.rho;  in.rhoV = f.rho_v;  in.muL = f.sat.mu;
    in.muV = f.mu_v;      in.cpL = f.sat.cp;  in.kL = f.sat.lambda;
    in.Dt = b.tubeID;  in.Do = b.tubeOD;  in.L = b.tubeLength;  in.nt = N;
    in.Din = f.Din;  in.Lin = f.Lin;  in.Dex = f.Dex;  in.Lex = f.Lex;
    in.mV = Qw / f.hfg;
    in.dTdPsat = f.dTdPsat;
    in.dTmSensible = dTm;
    in.U_of = U_of;
    s.loop = thermosiphon::solveLoop(in);
    if (!s.loop.circulates) return s;
    s.T_C = f.Tsat + s.loop.dT_BC;
    s.P_C = f.P + s.loop.dT_BC / f.dTdPsat;
    s.dTmBoiling = dTm - s.loop.dT_BC;
    if (!(s.dTmBoiling > 0.0)) return s;

    flowBoiling::ChenInput c;
    c.G = s.loop.Gt;  c.x = 0.5 * s.loop.xe;  c.D = b.tubeID;
    c.rhoL = in.rhoL;  c.rhoV = in.rhoV;  c.muL = in.muL;  c.muV = in.muV;
    c.cpL = in.cpL;  c.kL = in.kL;  c.sigma = f.sigma;  c.hfg = f.hfg;
    //  A MIXTURE on `mixtureCorrection Palen;`: Mostinski's flux-form
    //  coefficient with Palen's F_P and F_m replaces Forster-Zuber inside
    //  Chen (Serth & Lestina 2014 pp. 342-343; `htc/Thermosiphon.H` 2b), the
    //  factor from the kettle's own `mixtureFactor`.
    const bool palen = (f.mixture == "Palen");
    const scalar FP = palen
        ? Mostinski::FP(s.P_C / f.Pc, true, f.BR > 0.0) : 0.0;
    const scalar aM = palen ? Mostinski::prefactor(f.Pc, FP) : 0.0;
    scalar qIn = 0.0, hnb = 0.0, Fc = 1.0;
    auto at = [&](scalar dT)
    {
        c.dTe = dT;  c.dPsat = dT / f.dTdPsat;
        if (!palen) return flowBoiling::chen(c);
        return flowBoiling::chenOnFlux(c, aM, 0.7,
            [&](scalar q, scalar h_id) { return mixtureFactor(f, q, h_id); },
            qIn, hnb, Fc);
    };
    const scalar ratio = b.tubeOD / b.tubeID;               // A_o / A_film
    const scalar Urest = U_of(1.0e300);
    scalar lo = 0.0, hi = s.dTmBoiling;
    for (int it = 0; it < 200 && hi - lo > 1.0e-12 * s.dTmBoiling; ++it)
    {
        const scalar mid = 0.5 * (lo + hi);
        (at(mid).h * mid / ratio - (s.dTmBoiling - mid) * Urest > 0.0
            ? hi : lo) = mid;
    }
    s.dT = 0.5 * (lo + hi);
    s.chen = at(s.dT);
    s.h_nb = hnb;  s.F_c = Fc;  s.r.F_P = FP;
    s.h = s.chen.h;
    s.q = s.h * s.dT;
    s.U_boiling = U_of(s.h);
    s.q_outside = s.U_boiling * s.dTmBoiling;
    const scalar perLength = N * pi * b.tubeOD * s.q_outside;      // W/m
    s.L_required = (Qw - s.loop.q_BC) / perLength;
    s.Qdelivered = s.loop.q_BC + perLength * s.loop.LCD;
    return s;
}

//  THE DEW POINT of the pool's composition at the pool pressure, for the
//  boiling range BR = T_dew - T_bubble of the mixture factor: the lowest T
//  at which the composition's own equilibrium is all vapour, bisected
//  between the bubble point and the highest pure boiling point present.
scalar dewTemperature(const ThermoPackage& tp, const sVector& z, scalar P,
                      scalar Tbub, const std::string& who)
{
    auto allVapour = [&](scalar T)
    {
        auto fs = flashState::equilibriumAt(T, P, z, false, 0.5, tp, who,
                                            "design");
        if (!fs) throw std::runtime_error("no equilibrium at "
                                          + std::to_string(T) + " K");
        return fs->V_over_F >= 1.0 - 1.0e-9;
    };
    scalar hi = Tbub;
    for (std::size_t i = 0; i < tp.n() && i < z.size(); ++i)
        if (z[i] > 1.0e-6)
            hi = std::max(hi, saturationCurveSeed(tp, i, P));
    hi += 1.0;
    for (int k = 0; k < 40 && !allVapour(hi); ++k) hi += 5.0;
    if (!allVapour(hi)) throw std::runtime_error("no dew point found below "
                                                 + std::to_string(hi) + " K");
    scalar lo = Tbub;
    for (int it = 0; it < 60 && hi - lo > 1.0e-6; ++it)
    {
        const scalar mid = 0.5 * (lo + hi);
        (allVapour(mid) ? hi : lo) = mid;
    }
    return 0.5 * (lo + hi);
}

//  THE KETTLE'S VAPOUR SPACE (C565 slice 1; Serth & Lestina 2014 sec.
//  10.3.5, eqs. 10.2-10.3, after Palen & Small 1964).  The allowable VAPOUR
//  LOADING -- vapour mass flow per volume of vapour space -- that lets
//  entrained drops settle is, in SI,
//
//      VL = 80.5 rho_v [sigma / (rho_l - rho_v)]^0.5       [kg/(s m3)]
//
//  (the source's 2290 rho_v [sigma/(rho_l - rho_v)]^0.5 lbm/(h ft3), rho in
//  lbm/ft3, sigma in dyn/cm).  The DOME SEGMENT -- the circular segment of
//  the kettle shell above the liquid surface -- must have an area
//  SA >= m_v / (L VL).  The liquid stands at the bundle's top (D_b + the
//  bundle clearance) plus a DECLARED froth allowance; the source's rule of
//  thumb -- the top tube at least 0.4 D below the top of the shell -- is the
//  floor.  The kettle diameter is the smallest that satisfies both.
struct KettleSpace
{
    scalar VL_allow = 0.0;      // [kg/s/m3]
    scalar SA_req = 0.0;        // [m2]
    scalar hLiquid = 0.0;       // [m] liquid surface above the shell bottom
    scalar D = 0.0;             // [m] kettle shell inside diameter
    scalar SA = 0.0;            // [m2] dome segment at D
    scalar VL = 0.0;            // [kg/s/m3] actual loading at D
    scalar chord = 0.0;         // [m] width of the liquid surface
    scalar u_surface = 0.0;     // [m/s] vapour velocity leaving the surface
    bool   ruleGoverns = false; // the 0.4 D rule set D, not the loading
};

scalar domeSegmentArea(scalar D, scalar hLiquid)
{
    const scalar R = 0.5 * D, hd = D - hLiquid;       // dome height
    if (!(hd > 0.0)) return 0.0;
    if (hd >= D) return M_PI * R * R;
    return R * R * std::acos((R - hd) / R)
         - (R - hd) * std::sqrt(std::max(0.0, 2.0 * R * hd - hd * hd));
}

KettleSpace kettleVapourSpace(scalar mdot_v, scalar L, scalar bundleShellID,
                              scalar froth, scalar rho_v, scalar rho_l,
                              scalar sigma)
{
    KettleSpace k;
    k.VL_allow = 80.5 * rho_v * std::sqrt(sigma / (rho_l - rho_v));
    k.SA_req = mdot_v / (L * k.VL_allow);
    k.hLiquid = bundleShellID + froth;
    const scalar Dmin = bundleShellID / 0.6;          // the 0.4 D rule
    scalar lo = std::max(Dmin, k.hLiquid * (1.0 + 1.0e-9)), hi = lo;
    if (domeSegmentArea(lo, k.hLiquid) >= k.SA_req)
        k.ruleGoverns = true;
    else
    {
        for (int it = 0; it < 60 && domeSegmentArea(hi, k.hLiquid) < k.SA_req; ++it)
            hi *= 1.5;
        for (int it = 0; it < 200 && hi - lo > 1.0e-10 * hi; ++it)
        {
            const scalar mid = 0.5 * (lo + hi);
            (domeSegmentArea(mid, k.hLiquid) >= k.SA_req ? hi : lo) = mid;
        }
    }
    k.D = k.ruleGoverns ? lo : hi;
    k.SA = domeSegmentArea(k.D, k.hLiquid);
    k.VL = mdot_v / (L * k.SA);
    const scalar hd = k.D - k.hLiquid;
    k.chord = 2.0 * std::sqrt(std::max(0.0, hd * (k.D - hd)));
    k.u_surface = mdot_v / (rho_v * k.chord * L);
    return k;
}

std::vector<EquipmentSizing> run(const std::string& unitName, scalar Q_kW,
    const SimulationResult& result, const Material& material,
    const DictPtr& designRules,
    const ShellTubeHX::PhaseChangeProcess* pcp,
    const std::string& equipmentTag)
{
    const std::string who = pcp
        ? "ShellTubeHX: column '" + unitName + "' " + equipmentTag + " (design)"
        : "ShellTubeHX: unit '" + unitName + "' (design)";
    auto dg = designRules->subDict("design");

    //  ---- the method: a closed set, and an unknown word refuses ---------
    const std::string method = dg->lookupWord("method");
    if (method != "Kern")
        throw std::runtime_error(who + ": " + registryRefusal::message(
            "exchanger design method", method, {"Kern"}, "Accepted"));

    if (!result.thermoForPost)
        throw std::runtime_error(who + ": this run carries no thermophysical"
            " package for its post-processing passes (only choupoSolve attaches"
            " one), and a film coefficient cannot be formed without one.");
    const std::shared_ptr<const ThermoPackage> pkg = result.thermoForPost();
    if (!pkg)
        throw std::runtime_error(who + ": the case's package could not be"
            " built for post-processing.");
    const ThermoPackage& tp = *pkg;

    //  A column's exchanger (C124) has no ports of its own: its process side
    //  arrives as data, and the topology is not consulted.
    const FlatUnit* fu = nullptr;
    for (const auto& u : result.topology) if (u.name == unitName) fu = &u;
    if (!pcp && (!fu || fu->ins.empty() || fu->ins.size() != fu->outs.size()
        || fu->ins.size() > 2))
        throw std::runtime_error(who + ": the design route needs the unit's"
            " ports -- one inlet and one outlet (a heater/cooler against a"
            " utility) or two of each (a two-stream exchanger) -- and the"
            " solved topology does not give them.");
    auto streamOf = [&](const std::string& n) -> const ProcessStream&
    {
        auto it = result.streams.find(n);
        if (it == result.streams.end())
            throw std::runtime_error(who + ": port stream '" + n + "' is not"
                " in the solved flowsheet.");
        if (it->second.z.size() != tp.n())
            throw std::runtime_error(who + ": stream '" + n + "' does not"
                " match the case's component list.");
        return it->second;
    };

    //  ---- the bundle, as the designer chose it ----------------------------
    TubeBundle b;
    b.tubeOD     = dg->lookupScalar("tubeOD",     Dims::length);
    b.tubeID     = dg->lookupScalar("tubeID",     Dims::length);
    b.tubeLength = dg->lookupScalar("tubeLength", Dims::length);
    b.pitch      = dg->lookupScalar("tubePitch",  Dims::length);
    const std::string pattern = dg->lookupWord("tubePattern");
    if (pattern != "triangular" && pattern != "square")
        throw std::runtime_error(who + ": " + registryRefusal::message(
            "tube pattern", pattern, {"triangular", "square"}, "Accepted"));
    b.triangular = (pattern == "triangular");
    const scalar passesDeclared = dg->lookupScalar("tubePasses");
    b.passes = static_cast<int>(std::lround(passesDeclared));
    if (std::abs(passesDeclared - b.passes) > 1.0e-9
        || !shellTubeDesign::listedPassCount(b.passes))
        throw std::runtime_error(who + ": `tubePasses` must be 1, 2, 4, 6 or 8"
            " -- the counts the bundle-diameter table (Sinnott's K1, n1)"
            " carries.");
    const scalar baffleRatio = dg->lookupScalar("baffleSpacingRatio");
    //  SHELLS IN SERIES (optional, default 1).  Only for ONE tube pass: n
    //  identical 1-1 shells in counter-current series are thermally one
    //  counter-current exchanger n times as long (F = 1, the same flow through
    //  every bundle), which is the remedy a temperature cross needs.  With 2+
    //  tube passes the shells' F would be a different formula, not built.
    const scalar shellsDeclared = dg->found("shellsInSeries")
                                ? dg->lookupScalar("shellsInSeries") : 1.0;
    const int nShells = static_cast<int>(std::lround(shellsDeclared));
    if (std::abs(shellsDeclared - nShells) > 1.0e-9 || nShells < 1)
        throw std::runtime_error(who + ": `shellsInSeries` must be a whole"
            " number >= 1.");
    if (!(b.tubeID > 0.0) || !(b.tubeOD > b.tubeID) || !(b.tubeLength > 0.0)
        || !(b.pitch > b.tubeOD) || !(baffleRatio > 0.0))
        throw std::runtime_error(who + ": inconsistent bundle (need"
            " 0 < tubeID < tubeOD, tubeLength > 0, tubePitch > tubeOD,"
            " baffleSpacingRatio > 0).");
    if (nShells > 1 && b.passes != 1)
        throw std::runtime_error(who + ": `shellsInSeries " + std::to_string(
            nShells) + ";` with " + std::to_string(b.passes) + " tube passes --"
            " the LMTD correction of 1-2 shells in series is not built.  Shells"
            " in series are designed here with ONE tube pass (counter-current,"
            " F = 1).");
    if (!(material.thermalConductivity > 0.0))
        throw std::runtime_error(who + ": material '" + material.name
            + "' carries no `thermalConductivity`, so the tube wall cannot be"
              " priced -- add it to data/standards/assets/" + material.name
            + ".dat.");
    b.wallK = material.thermalConductivity;

    //  ---- fouling: DECLARED, never defaulted ------------------------------
    //  A clean-tube design is a legitimate choice and `0` declares it; what
    //  is refused is an exchanger designed on a fouling nobody chose.
    if (!dg->found("fouling"))
        throw std::runtime_error(who + ": `design {}` declares no `fouling {"
            " tubeSide <R> m2.K/W; shellSide <R> m2.K/W; }`.\n  The fouling"
            " resistance is a design allowance the designer chooses per side"
            " (TEMA tabulates typical values per service); it is not"
            " defaulted.  Declare 0 on a side to design it CLEAN, said.");
    auto fd = dg->subDict("fouling");
    const scalar RfTube  = fd->lookupScalar("tubeSide",  Dims::thermalResistance);
    const scalar RfShell = fd->lookupScalar("shellSide", Dims::thermalResistance);
    if (RfTube < 0.0 || RfShell < 0.0)
        throw std::runtime_error(who + ": a fouling resistance must be >= 0.");

    const scalar Qw = std::abs(Q_kW) * 1000.0;
    if (!(Qw > 0.0))
        throw std::runtime_error(who + ": the unit's duty is zero; there is"
            " nothing to design.");

    Side tube, shell;
    ExchangerSide xTube, xShell;    // what the sheet's `exchanger {}` says (C51)
    std::string basisFluids;        // the sentence on where properties come from
    std::vector<std::string> notes; // conditional statements for the basis
    scalar LMTD = 0.0, Thi = 0, Tho = 0, tci = 0, tco = 0;
    scalar mdotUtility = -1.0;      // < 0: no utility (two process streams)
    std::string uName;
    bool condensing = false;
    //  a condensing utility's computed film (C539): its fluid, its film
    std::shared_ptr<const ThermoPackage> steamPkg;
    std::unique_ptr<PcFilm>              steamFilm;
    std::string                          steamSource;
    std::string ratedNote;
    scalar A_rated = -1.0, U_rated = -1.0;

    auto requireCorr = [&](Side& s, const char* block)
    { s.corr = correlation(dg, block, who); };
    //  The process side's film is a phase-change film (C124): a single-phase
    //  correlation declared for it would be evaluated nowhere.
    auto refusePhaseChangeCorr = [&](const char* block)
    {
        if (dg->found(block))
            throw std::runtime_error(who + ": `" + block + " {}` is declared"
                " for the process side, whose film is a PHASE-CHANGE film ("
                + std::string(pcp && pcp->boiling ? "`boiling {}`"
                                                  : "`condensation {}`")
                + ") -- no single-phase correlation is evaluated there.  Delete"
                  " `" + block + " {}`.");
    };
    //  THE PHASE-CHANGE PROCESS SIDE of a column's exchanger (C124): its film
    //  model, its properties from the case's package, and the sentences the
    //  sheet carries.  Everything else -- the bundle, the fouling, the
    //  utility, the search, the record -- is this route's own.
    auto phaseChangeSide = [&](Side& P, ExchangerSide& XP, bool inTubes)
    {
        const bool boil = pcp->boiling;
        const char* block = boil ? "boiling" : "condensation";
        refusePhaseChangeCorr(inTubes ? "tubeSide" : "shellSide");
        const bool flow = boil && inTubes;
        const std::string thermosiphonGrammar =
            "`boiling { model Chen; thermosiphon { inletLine { diameter <m>;"
            " equivalentLength <m>; } returnLine { diameter <m>;"
            " equivalentLength <m>; } } }`";
        if (flow && !dg->found(block))
            throw std::runtime_error(who + ": `processSide tube;` on a"
                " reboiler is a VERTICAL THERMOSIPHON -- boiling inside the"
                " tubes is flow boiling, circulated by the loop's own"
                " hydraulics -- and `design {}` declares no "
                + thermosiphonGrammar + ".  (A kettle boils its pool on the"
                " OUTSIDE of the bundle: `processSide shell;`.)");
        if (!dg->found(block))
            throw std::runtime_error(who + ": the process side "
                + std::string(boil ? "BOILS" : "CONDENSES") + ", and `design {}`"
                " declares no `" + block + " { model "
                + (boil ? "Rohsenow; Csf <C_sf>; s <exponent>; citation \"...\";"
                        : "NusseltFilm; orientation verticalTube|horizontalTube;")
                + " }` -- the film model of that side is the designer's choice"
                  " and is not defaulted.");
        auto bd = dg->subDict(block);
        const std::string model = bd->lookupWord("model");
        if (flow && model != "Chen")
            throw std::runtime_error(who + ": `processSide tube;` on a"
                " reboiler is a VERTICAL THERMOSIPHON -- boiling inside the"
                " tubes is flow boiling -- and `boiling { model " + model
                + "; }` is not a flow-boiling model.  Declare "
                + thermosiphonGrammar + ", or `processSide shell;` for a"
                  " kettle.");
        if (boil && !inTubes && model == "Chen")
            throw std::runtime_error(who + ": `boiling { model Chen; }` is"
                " flow boiling INSIDE vertical tubes (a thermosiphon) and the"
                " process side is the shell.  Declare `processSide tube;`, or"
                " a pool model (Rohsenow, Mostinski, Cooper) for a kettle.");
        const std::vector<std::string> accepted = boil
            ? std::vector<std::string>{"Rohsenow", "Mostinski", "Cooper", "Chen"}
            : std::vector<std::string>{"NusseltFilm"};
        if (std::find(accepted.begin(), accepted.end(), model) == accepted.end())
            throw std::runtime_error(who + ": " + registryRefusal::message(
                std::string(boil ? "nucleate-boiling" : "film-condensation")
                + " model", model, accepted, "Accepted"));
        const bool reduced = boil && !flow && model != "Rohsenow";
        PhaseChangeHTC::registerBuiltins();     // idempotent
        auto f = std::make_unique<PcFilm>();
        f->boiling = boil;
        if (!flow)
        {
            f->model = PhaseChangeHTC::New(model);
            f->model->readParameters(bd);
        }
        f->flow = flow;
        f->tp = &tp;
        f->who = who;
        f->P = pcp->P;
        f->z = pcp->z;
        f->modelName = model;
        f->reduced = reduced;
        //  THE BOILING RANGE BR = T_dew - T_bubble of a mixture factor:
        //  declared, or the package's own dew point of the boiling liquid.
        //  ONE reader for the kettle's pool and the thermosiphon's tubes.
        auto readBoilingRange = [&]()
        {
            if (bd->found("boilingRange"))
            {
                f->BR = bd->lookupScalar("boilingRange");
                f->BRsource = "declared";
            }
            else
            {
                try
                {
                    f->BR = dewTemperature(tp, pcp->z, pcp->P,
                                           pcp->T_in, who) - pcp->T_in;
                }
                catch (const std::exception& ex)
                {
                    throw std::runtime_error(who + ": the pool's dew"
                        " point could not be found (" + ex.what()
                        + "), so its boiling range is unknown.  Declare"
                          " it: `boilingRange <K>;` in `boiling {}`.");
                }
                f->BRsource = "computed";
            }
            if (!(f->BR >= 0.0)) f->BR = 0.0;
        };
        if (reduced)
        {
            //  THE REDUCED-PRESSURE ROUTE (C565): what the designer chooses is
            //  declared, never defaulted -- the pressure function (Mostinski),
            //  whether the bundle is credited, and how a mixture is treated.
            for (const char* k : {"Csf", "s"})
                if (bd->found(k))
                    throw std::runtime_error(who + ": `boiling { " + k + " }`"
                        " is Rohsenow's surface-fluid data; `model " + model
                        + ";` is a reduced-pressure correlation and reads none."
                          "  Delete it.");
            if (model == "Mostinski" && !bd->found("pressureFactor"))
                throw std::runtime_error(who + ": `boiling { model Mostinski; }`"
                    " declares no `pressureFactor`.  `pressureFactor Mostinski;`"
                    " is the original F_P = 1.8 P_r^0.17 + 4 P_r^1.2 + 10"
                    " P_r^10; `pressureFactor Palen;` is the lower one Palen"
                    " recommends for design.  Not defaulted.");
            if (model == "Cooper")
            {
                if (bd->found("pressureFactor"))
                    throw std::runtime_error(who + ": `pressureFactor` belongs"
                        " to `model Mostinski;`; Cooper's pressure function is"
                        " its own.  Delete it.");
                if (bd->found("roughness"))
                    f->Rp = bd->lookupScalar("roughness");   // [um]
                if (!(f->Rp > 0.0))
                    throw std::runtime_error(who + ": `boiling { roughness }`"
                        " (Cooper's R_p, micrometres) must be > 0.");
            }
            if (!bd->found("bundleCorrection"))
                throw std::runtime_error(who + ": `boiling {}` declares no"
                    " `bundleCorrection`.  " + model + " is a SINGLE-TUBE"
                    " correlation; `bundleCorrection Palen;` credits the"
                    " bundle's circulation (h_b = h_nb F_b + h_nc, with"
                    " `naturalConvection <W/m2/K>;`) and derates the critical"
                    " heat flux by the bundle factor; `bundleCorrection none;`"
                    " designs every tube as if it were alone.  Not defaulted.");
            const std::string bw = bd->lookupWord("bundleCorrection");
            if (bw != "Palen" && bw != "none")
                throw std::runtime_error(who + ": " + registryRefusal::message(
                    "bundle-boiling correction", bw, {"Palen", "none"},
                    "Accepted"));
            f->bundlePalen = (bw == "Palen");
            if (f->bundlePalen)
            {
                if (!bd->found("naturalConvection"))
                    throw std::runtime_error(who + ": `bundleCorrection"
                        " Palen;` needs `naturalConvection <W/m2/K>;`, the"
                        " liquid's natural-convection coefficient h_nc in h_b ="
                        " h_nb F_b + h_nc.  Palen's rough values are 250 W/m2/K"
                        " for hydrocarbons and 1000 W/m2/K for water and"
                        " aqueous solutions (Serth & Lestina 2014 sec. 9.3.3)."
                        "  Not defaulted.");
                f->hnc = bd->lookupScalar("naturalConvection",
                                          Dims::heatTransfer_h);
                if (!(f->hnc >= 0.0))
                    throw std::runtime_error(who + ": `naturalConvection` must"
                                             " be >= 0.");
            }
            else if (bd->found("naturalConvection"))
                throw std::runtime_error(who + ": `naturalConvection` is read"
                    " only with `bundleCorrection Palen;`.  Delete it.");
            f->froth = bd->found("frothAllowance")
                ? bd->lookupScalar("frothAllowance", Dims::length) : 0.0;
            if (!(f->froth >= 0.0))
                throw std::runtime_error(who + ": `frothAllowance` must be >= 0.");
            f->M = meanMolarMass(tp, pcp->z);
            int nComp = 0;
            for (std::size_t i = 0; i < tp.n() && i < pcp->z.size(); ++i)
                if (pcp->z[i] > 0.0)
                {
                    f->Pc += pcp->z[i] * tp.comp(i).Pc() * 1.0e5;      // Pa
                    if (pcp->z[i] > 1.0e-6) ++nComp;
                }
            if (!(f->Pc > pcp->P))
                throw std::runtime_error(who + ": the pool's (pseudo-)critical"
                    " pressure " + std::to_string(f->Pc) + " Pa is not above"
                    " its pressure -- " + model + " has no reduced pressure to"
                    " work with.");
            if (nComp > 1)
            {
                if (!bd->found("mixtureCorrection"))
                    throw std::runtime_error(who + ": the boiling pool is a"
                        " MIXTURE and `boiling {}` declares no"
                        " `mixtureCorrection`.  `mixtureCorrection Palen;`"
                        " (Mostinski only) multiplies h_nb by F_m = 1/(1 +"
                        " 0.023 q^0.15 BR^0.75); `mixtureCorrection"
                        " ThomeShakir;` by 1/{1 + (BR h_id/q)[1 - exp(-q/("
                        "rho_l h_fg 0.0003))]}; `mixtureCorrection none;`"
                        " credits nothing and is NOT on the safe side.  BR is"
                        " the pool's boiling range T_dew - T_bubble.  Not"
                        " defaulted.");
                f->mixture = bd->lookupWord("mixtureCorrection");
                if (f->mixture != "Palen" && f->mixture != "ThomeShakir"
                    && f->mixture != "none")
                    throw std::runtime_error(who + ": "
                        + registryRefusal::message("mixture-boiling correction",
                            f->mixture, {"Palen", "ThomeShakir", "none"},
                            "Accepted"));
                if (f->mixture == "Palen" && model != "Mostinski")
                    throw std::runtime_error(who + ": `mixtureCorrection"
                        " Palen;` is calibrated on the Mostinski correlation"
                        " and is not conservative on any other (Serth & Lestina"
                        " 2014 sec. 9.2.2, Example 9.2 c).  With `model "
                        + model + ";` use `mixtureCorrection ThomeShakir;`.");
                if (f->mixture != "none") readBoilingRange();
            }
            else if (bd->found("mixtureCorrection"))
                throw std::runtime_error(who + ": `mixtureCorrection` is"
                    " declared but the pool is one component -- nothing to"
                    " correct.  Delete it.");
            f->chf = PhaseChangeHTC::New("ZuberCHF");
        }
        else if (flow)
        {
            //  THE VERTICAL THERMOSIPHON (C565 slice 2).  What the designer
            //  declares is the PIPING: the loop's hydraulics set the
            //  circulation, so the two lines are part of the exchanger.
            for (const char* k : {"Csf", "s", "citation", "pressureFactor",
                                  "roughness", "bundleCorrection",
                                  "naturalConvection", "frothAllowance"})
                if (bd->found(k))
                    throw std::runtime_error(who + ": `boiling { " + k + " }`"
                        " belongs to a kettle's pool-boiling models; `model"
                        " Chen;` (flow boiling in a thermosiphon's tubes)"
                        " does not read it.  Delete it.");
            if (b.passes != 1)
                throw std::runtime_error(who + ": a vertical thermosiphon has"
                    " ONE tube pass (the two-phase mixture leaves at the top"
                    " tubesheet); `tubePasses " + std::to_string(b.passes)
                    + ";` is declared.  Declare `tubePasses 1;`.");
            if (nShells != 1)
                throw std::runtime_error(who + ": a vertical thermosiphon is"
                    " designed as ONE shell on one circulation loop;"
                    " `shellsInSeries " + std::to_string(nShells) + ";` is"
                    " declared.");
            if (!bd->found("thermosiphon"))
                throw std::runtime_error(who + ": `boiling { model Chen; }`"
                    " declares no `thermosiphon {}` block.  The circulation"
                    " rate is the result of the loop's pressure balance, so"
                    " the two lines must be declared: " + thermosiphonGrammar
                    + " (equivalent lengths include fittings, entrance and"
                      " exit).  Not defaulted.");
            const DictPtr td = bd->subDict("thermosiphon");
            auto line = [&](const char* name, scalar& D, scalar& L)
            {
                if (!td->found(name))
                    throw std::runtime_error(who + ": `thermosiphon {}`"
                        " declares no `" + std::string(name) + " { diameter"
                        " <m>; equivalentLength <m>; }`.");
                const DictPtr ld = td->subDict(name);
                for (const char* k : {"diameter", "equivalentLength"})
                    if (!ld->found(k))
                        throw std::runtime_error(who + ": `thermosiphon { "
                            + std::string(name) + " {} }` declares no `" + k
                            + "`.");
                D = ld->lookupScalar("diameter");
                L = ld->lookupScalar("equivalentLength");
                if (!(D > b.tubeID) || !(L > 0.0))
                    throw std::runtime_error(who + ": `thermosiphon { "
                        + std::string(name) + " {} }`: the line's inside"
                        " diameter must exceed one tube's and its equivalent"
                        " length must be > 0.");
            };
            line("inletLine",  f->Din, f->Lin);
            line("returnLine", f->Dex, f->Lex);
            for (std::size_t i = 0; i < tp.n() && i < pcp->z.size(); ++i)
                if (pcp->z[i] > 0.0)
                    f->Pc += pcp->z[i] * tp.comp(i).Pc() * 1.0e5;      // Pa
            f->M = meanMolarMass(tp, pcp->z);
            if (!(f->Pc > pcp->P))
                throw std::runtime_error(who + ": the liquid's (pseudo-)"
                    "critical pressure " + std::to_string(f->Pc) + " Pa is not"
                    " above its pressure -- there is no boiling to design.");
            //  A MIXTURE (E58): `mixtureCorrection Palen;` puts Mostinski's
            //  coefficient with Palen's F_P and F_m in place of Forster-Zuber
            //  (`htc/Thermosiphon.H` 2b).  Not declared = the case as it ran
            //  before the key existed: Forster-Zuber, and the run WARNS.
            int nComp = 0;
            for (std::size_t i = 0; i < tp.n() && i < pcp->z.size(); ++i)
                if (pcp->z[i] > 1.0e-6) ++nComp;
            if (bd->found("mixtureCorrection"))
            {
                if (nComp < 2)
                    throw std::runtime_error(who + ": `mixtureCorrection` is"
                        " declared but the boiling liquid is one component --"
                        " nothing to correct.  Delete it.");
                f->mixture = bd->lookupWord("mixtureCorrection");
                if (f->mixture == "ThomeShakir")
                    throw std::runtime_error(who + ": `mixtureCorrection"
                        " ThomeShakir;` is a POOL-boiling factor (a kettle's);"
                        " no source read here prescribes it on Chen's nucleate"
                        " term.  In a thermosiphon's tubes declare"
                        " `mixtureCorrection Palen;` (Mostinski's coefficient"
                        " with Palen's mixture factor in place of"
                        " Forster-Zuber: Serth & Lestina 2014 pp. 342-343) or"
                        " `mixtureCorrection none;`.");
                if (f->mixture != "Palen" && f->mixture != "none")
                    throw std::runtime_error(who + ": "
                        + registryRefusal::message("mixture-boiling correction",
                            f->mixture, {"Palen", "none"}, "Accepted"));
                if (f->mixture != "none") readBoilingRange();
            }
            else if (bd->found("boilingRange"))
                throw std::runtime_error(who + ": `boilingRange` is read only"
                    " with `mixtureCorrection Palen;`.  Delete it, or declare"
                    " the correction.");
        }
        else if (boil)
        {
            for (const char* k : {"Csf", "s", "citation"})
                if (!bd->found(k))
                    throw std::runtime_error(who + ": `boiling {}` declares no `"
                        + std::string(k) + "`.  Rohsenow's surface-fluid C_sf is"
                          " surface-finish laboratory data (the flux goes as"
                          " C_sf^-3, so it is +/-100 %), s is its Prandtl"
                          " exponent (1.0 for water, 1.7 for other fluids),"
                          " and the source of both must be stated: `Csf <x>;"
                          " s <y>; citation \"...\";`.  None is defaulted.");
            f->Csf = bd->lookupScalar("Csf");
            f->sExp = bd->lookupScalar("s");
            f->citation = bd->lookupWord("citation");
            if (!(f->Csf > 0.0) || !(f->sExp > 0.0))
                throw std::runtime_error(who + ": `Csf` and `s` must be > 0.");
            f->chf = PhaseChangeHTC::New("ZuberCHF");
        }
        else
        {
            f->orientation = bd->lookupWord("orientation");
            if (f->orientation != "verticalTube"
                && f->orientation != "horizontalTube")
                throw std::runtime_error(who + ": " + registryRefusal::message(
                    "condensing surface orientation", f->orientation,
                    {"verticalTube", "horizontalTube"}, "Accepted"));
            if (f->orientation == "horizontalTube" && inTubes)
                throw std::runtime_error(who + ": condensation INSIDE"
                    " horizontal tubes is a stratified or annular two-phase"
                    " flow, not a falling film, and Nusselt's film does not"
                    " describe it.  Condense on the OUTSIDE of horizontal"
                    " tubes (`processSide shell;`) or in VERTICAL tubes"
                    " (`orientation verticalTube;`).");
        }
        //  THE TEMPERATURES ARE THE COLUMN'S: a condensate film between the
        //  vapour's dew point and the liquid's bubble point (their mean is
        //  where the film is driven from), a pool at its bubble point.
        //  h_fg is the LATENT heat at T_sat, at the condensate's (the
        //  pool's) composition -- the package's vapour-minus-liquid enthalpy
        //  there, the quantity the two correlations are written in (Nusselt
        //  adds the condensate's subcooling himself, 0.68 cp dT_film).
        f->Tsat = boil ? pcp->T_in : 0.5 * (pcp->T_in + pcp->T_out);
        const scalar M = meanMolarMass(tp, pcp->z) / 1000.0;     // kg/mol
        const scalar hV = tp.H_stream_formation(f->Tsat, pcp->P, 1.0, pcp->z);
        const scalar hL = tp.H_stream_formation(f->Tsat, pcp->P, 0.0, pcp->z);
        f->hfg = (hV - hL) / M;                                  // J/kg
        if (!std::isfinite(f->hfg) || !(f->hfg > 0.0))
            throw std::runtime_error(who + ": the package gives no positive"
                " latent heat at " + std::to_string(f->Tsat) + " K -- the film"
                " cannot be formed without one.");
        f->rho_v = tp.density(f->Tsat, pcp->P, pcp->z, DensityPhase::Vapour);
        if (!std::isfinite(f->rho_v) || !(f->rho_v > 0.0))
            throw std::runtime_error(who + ": the package gives no vapour"
                " density at " + std::to_string(f->Tsat) + " K.");
        if (boil)
        {
            FluidState s;
            s.label = "boiling pool (saturated liquid)";
            s.T = f->Tsat;  s.P = pcp->P;  s.z = pcp->z;  s.vapour = false;
            f->sat = price(tp, s, true, who);
            if (!tp.hasSurfaceTension() && tp.pureFluidSelections().empty())
                throw std::runtime_error(who + ": nucleate boiling and its"
                    " critical heat flux both need the liquid's SURFACE"
                    " TENSION, and the case's package declares no model for it"
                    " -- add `transport { interface { surfaceTension { model"
                    " BrockBird; } } }` to constant/thermoPhysPropDict.");
            f->sigma = liquidProperty::evaluate(tp, liquidProperty::Property::surfaceTension, f->Tsat, pcp->P, pcp->z, liquidProperty::Consumer{"sizing.shellTubeHX", who}).value;
            if (!std::isfinite(f->sigma) || !(f->sigma > 0.0))
                throw std::runtime_error(who + ": the package's surface tension"
                    " at " + std::to_string(f->Tsat) + " K is not positive.");
            if (flow)
            {
                //  the saturated vapour's viscosity (X_tt) and the slope of
                //  the liquid's own bubble line (the sensible zone, and
                //  Forster-Zuber's dP_sat = dT_e / (dT/dP)_sat)
                //  (dilute-gas viscosity at the liquid's composition; the
                //  package refuses by name when it declares no vapour model)
                f->mu_v = tp.viscosityGas(f->Tsat, pcp->z);
                const scalar dP = 0.02 * pcp->P;
                const scalar T1 = bubbleT(tp, pcp->z, pcp->P, f->Tsat);
                const scalar T2 = bubbleT(tp, pcp->z, pcp->P + dP, f->Tsat);
                f->dTdPsat = (T2 - T1) / dP;
                if (!std::isfinite(f->dTdPsat) || !(f->dTdPsat > 0.0)
                    || !std::isfinite(f->mu_v) || !(f->mu_v > 0.0))
                    throw std::runtime_error(who + ": the package gives no"
                        " positive vapour viscosity or bubble-line slope at "
                        + std::to_string(f->Tsat) + " K -- the thermosiphon's"
                        " loop cannot be closed without them.");
            }
        }
        P.film.mdot = Qw / f->hfg;           // the mass that changes phase
        P.Tprops = f->Tsat;
        //  NOT the C48 word `condensing`, which means a PARTIAL condenser
        //  designed on the gas film of the vapour that leaves -- a reader
        //  keyed on it (the GUI datasheet is) would draw this film as that.
        XP.regime = flow ? "flowBoiling"
                  : boil ? "nucleateBoiling" : "filmCondensation";
        XP.film = "computed";
        XP.correlation = model;

        //  the sentence the basis carries
        char nb[2800];
        if (flow)
        {
            scalar hChen = 0.0;
            thermosiphon::LoopResult lv;
            const scalar devChen = flowBoiling::verifyChen(hChen);
            const scalar devLoop = thermosiphon::verifyLoop(lv);
            if (devChen > 0.01 || devLoop > 0.02)
                throw std::runtime_error(who + ": the thermosiphon kernel no"
                    " longer reproduces its two textbook anchors (Chen "
                    + std::to_string(devChen) + ", loop "
                    + std::to_string(devLoop) + ") -- refusing to design.");
            char mx[640] = "";
            if (f->mixture == "Palen")
            {
                scalar hCM = 0.0;
                const scalar devCM = flowBoiling::verifyChenMostinski(hCM);
                if (devCM > 0.01)
                    throw std::runtime_error(who + ": Chen on Mostinski's"
                        " nucleate term no longer reproduces its textbook"
                        " anchor (" + std::to_string(devCM)
                        + ") -- refusing to design.");
                std::snprintf(mx, sizeof(mx),
                    "; MIXTURE CORRECTION APPLIED (`mixtureCorrection Palen;`):"
                    " Forster-Zuber is REPLACED in h_mic = S h_nb F_m by"
                    " Mostinski's h_nb = 0.00417 Pc^0.69 q^0.7 F_P with Palen's"
                    " pressure factor and his mixture factor F_m = 1/(1 +"
                    " 0.023 q^0.15 BR^0.75) on the boiling range %.3f K (%s),"
                    " q = h dT_e the total flux at the wall (Serth & Lestina"
                    " 2014 pp. 342-343, eqs. 9.2b, 9.17b); conservative for"
                    " the nucleate term only -- Chen's F and S stay a"
                    " pure-fluid fit; anchor %.4g vs 2829 W/m2/K (Example"
                    " 9.7 b)",
                    static_cast<double>(f->BR), f->BRsource.c_str(),
                    static_cast<double>(hCM));
            }
            std::snprintf(nb, sizeof(nb),
                "process side (%s) BOILS INSIDE the tubes of a VERTICAL"
                " THERMOSIPHON: the circulation rate is the root of the loop's"
                " pressure balance (Fair's method as printed by Serth & Lestina"
                " 2014 sec. 10.5: liquid leg against the two-phase static head"
                " at x_e/3, Mueller-Steinhagen & Heck friction at 2 x_e/3,"
                " acceleration; the f_tube, f_inletLine and f_returnLine of the"
                " sheet are Darcy factors; inlet line %.4g m x %.4g m and return line"
                " %.4g m x %.4g m equivalent, sump level at the upper"
                " tubesheet), the exit vapour fraction x_e its RESULT; a"
                " sensible zone to the point where the liquid saturates, then"
                " ONE boiling zone at x_e/2 on Chen's (1966) h = h_mic + h_mac"
                " with the later curve fits of his F and S figures and"
                " Forster-Zuber's dP_sat taken on the bubble line's slope"
                " %.4g K/Pa; all properties at the sump's %.2f K; the smallest"
                " N whose sensible + boiling zones deliver |Q|, so A_required"
                " = A |Q|/Q_delivered and U is the BOILING zone's; held under"
                " Fair's mist-flow mass flux and Palen's critical heat flux;"
                " h_fg %.5g J/kg, %.4g kg/s vaporised = |Q|/h_fg; kernel"
                " anchors: Chen %.4g vs 3784 W/m2/K (Example 9.7 a),"
                " circulation %.4g vs 14.340 kg/s at x_e %.4f vs 0.132"
                " (Example 10.4, whose printed iteration stops 0.3 %% from its"
                " own root)%s; %s",
                pcp->label.c_str(), static_cast<double>(f->Din),
                static_cast<double>(f->Lin), static_cast<double>(f->Dex),
                static_cast<double>(f->Lex), static_cast<double>(f->dTdPsat),
                static_cast<double>(f->Tsat), static_cast<double>(f->hfg),
                static_cast<double>(P.film.mdot), static_cast<double>(hChen),
                static_cast<double>(lv.mi), static_cast<double>(lv.xe),
                mx, pcp->source.c_str());
        }
        else if (reduced)
        {
            char mx[256] = "a one-component pool, F_c = 1";
            if (f->mixture != "none")
                std::snprintf(mx, sizeof(mx), "mixture factor F_c of %s on the"
                    " boiling range %.3f K (%s)",
                    f->mixture == "Palen" ? "Palen" : "Thome & Shakir",
                    static_cast<double>(f->BR), f->BRsource.c_str());
            else if (f->BR == 0.0 && bd->found("mixtureCorrection"))
                std::snprintf(mx, sizeof(mx), "a MIXTURE pool with"
                    " `mixtureCorrection none;`: F_c = 1, not on the safe side");
            char pf[96] = "";
            if (model == "Mostinski")
                std::snprintf(pf, sizeof(pf), ", pressureFactor %s",
                              bd->lookupWord("pressureFactor").c_str());
            else
                std::snprintf(pf, sizeof(pf), ", R_p %.3g um",
                              static_cast<double>(f->Rp));
            std::snprintf(nb, sizeof(nb),
                "process side (%s) BOILS as a POOL on the outside of the bundle"
                " (a kettle) at %.2f K: %s reduced-pressure nucleate"
                " coefficient h_nb = a q^n on one plain tube (P_r %.4f on the"
                " pseudo-critical pressure %.5g Pa, M %.4g kg/kmol%s); %s; %s;"
                " h_b = h_nb F_c F_b + h_nc and q = h_b dT_excess, at the one"
                " wall superheat where q equals U_rest (F LMTD - dT_excess);"
                " held under the Zuber critical heat flux%s; h_fg %.5g J/kg"
                " the package's vapour-minus-liquid enthalpy at the pool's T"
                " and composition, %.4g kg/s boiled = |Q|/h_fg; the kettle"
                " shell is SIZED for vapour disengagement (allowable vapour"
                " loading, Palen & Small 1964) with a froth allowance of %.3g"
                " m, and is NOT what is costed (the cost is the bundle"
                " shell's); %s",
                pcp->label.c_str(), static_cast<double>(f->Tsat),
                model.c_str(), static_cast<double>(pcp->P / f->Pc),
                static_cast<double>(f->Pc), static_cast<double>(f->M), pf,
                f->bundlePalen
                    ? "Palen's bundle convection factor F_b and the declared"
                      " natural-convection h_nc"
                    : "`bundleCorrection none;`: every tube as if alone (F_b ="
                      " 1, h_nc = 0)",
                mx,
                f->bundlePalen ? " times Palen's bundle factor phi_b"
                               : " of a flat plate (a bundle's is lower and"
                                 " `bundleCorrection none;` does not derate it)",
                static_cast<double>(f->hfg),
                static_cast<double>(P.film.mdot),
                static_cast<double>(f->froth), pcp->source.c_str());
        }
        else if (boil)
            std::snprintf(nb, sizeof(nb),
                "process side (%s) BOILS as a POOL on the outside of the bundle"
                " (a kettle) at %.2f K: Rohsenow nucleate flux with C_sf %.4g,"
                " s %.3g (%s) -- INDICATIVE, +/-100 %% -- at the one wall"
                " superheat where it equals U_rest (F LMTD - dT_excess); held"
                " under the Zuber critical heat flux (a flat-plate ceiling: a"
                " tube bundle's is lower and is not modelled); h_fg %.5g J/kg"
                " the package's vapour-minus-liquid enthalpy at the pool's T"
                " and composition, %.4g kg/s boiled = |Q|/h_fg; the flux is U F"
                " LMTD -- set by the temperatures and the resistances, NOT by"
                " the area; the kettle's enlarged vapour shell is not sized"
                " (the shell is the bundle's); %s",
                pcp->label.c_str(), static_cast<double>(f->Tsat),
                static_cast<double>(f->Csf), static_cast<double>(f->sExp),
                f->citation.c_str(), static_cast<double>(f->hfg),
                static_cast<double>(P.film.mdot), pcp->source.c_str());
        else
            std::snprintf(nb, sizeof(nb),
                "process side (%s) CONDENSES %.2f -> %.2f K: Nusselt laminar"
                " film on %s at the one film temperature difference where it"
                " equals U_rest (F LMTD - dT_film), film properties at T_film"
                " = T_sat - dT_film/2 (T_sat the mean %.2f K) from the case's"
                " package%s; h_fg %.5g J/kg the package's vapour-minus-liquid"
                " enthalpy at T_sat and the condensate's composition, %.4g kg/s"
                " condensed = |Q|/h_fg; a MIXTURE's vapour-side resistance"
                " (sensible cooling and diffusion through the vapour) is NOT"
                " credited; %s",
                pcp->label.c_str(), static_cast<double>(pcp->T_in),
                static_cast<double>(pcp->T_out),
                f->orientation == "horizontalTube"
                    ? "the OUTSIDE of horizontal tubes"
                    : "vertical tubes (height = tubeLength)",
                static_cast<double>(f->Tsat),
                f->orientation == "horizontalTube"
                    ? "; a vertical tier of N_rows tubes as Nusselt's h_1"
                      " N^-1/4 at the DEEPEST tier (D_b over the vertical"
                      " pitch, sqrt(3) x the pitch for a triangular layout)"
                      " -- the shorter tiers condense better, so this errs"
                      " on the SAFE side"
                    : "",
                static_cast<double>(f->hfg), static_cast<double>(P.film.mdot),
                pcp->source.c_str());
        notes.push_back(nb);
        P.pc = std::move(f);
    };
    auto refuseUnusedCorr = [&](const char* block)
    {
        if (dg->found(block))
            throw std::runtime_error(who + ": `" + block + " {}` is declared"
                " but that side's coefficient is DECLARED (`utilitySideFilm`),"
                " so no correlation is evaluated there -- delete one of the"
                " two.");
    };

    if (pcp || fu->ins.size() == 1)
    {
        //  ================== a cooler / heater against a utility ==========
        if (!designRules->found("utility"))
            throw std::runtime_error(who + ": a one-stream exchanger's design"
                " needs the utility on its other side -- declare `utility"
                " <name>;` (data/standards/utilities/) beside `design {}`.");
        uName = designRules->lookupWord("utility");
        const Utility& ut = UtilityCatalogue::byName(uName);
        const std::string where = dg->lookupWord("processSide");
        if (where != "tube" && where != "shell")
            throw std::runtime_error(who + ": " + registryRefusal::message(
                "process side", where, {"tube", "shell"}, "Accepted"));
        const bool processInTubes = (where == "tube");
        const bool cooling = Q_kW < 0.0;
        scalar Tpi = 0.0, Tpo = 0.0;
        if (pcp)
        {
            if (pcp->boiling == cooling)
                throw std::runtime_error(who + ": the process side is declared"
                    " to " + std::string(pcp->boiling ? "BOIL" : "CONDENSE")
                    + " but the duty is " + (cooling ? "a cooling" : "a heating")
                    + " one -- the column published a duty of the wrong sign"
                      " for this item.");
            Tpi = pcp->T_in;  Tpo = pcp->T_out;
        }
        else
        {
            Tpi = streamOf(fu->ins[0]).T;
            Tpo = streamOf(fu->outs[0]).T;
        }
        const scalar dT1 = cooling ? Tpi - ut.T_out : ut.T_out - Tpi;
        const scalar dT2 = cooling ? Tpo - ut.T_in  : ut.T_in  - Tpo;
        if (dT1 <= 0.0 || dT2 <= 0.0)
            refuseCross(unitName, uName, cooling, Tpi, Tpo, ut, dT1, dT2);
        LMTD = counterCurrentLMTD(dT1, dT2);
        if (cooling) { Thi = Tpi; Tho = Tpo; tci = ut.T_in; tco = ut.T_out; }
        else         { Thi = ut.T_in; Tho = ut.T_out; tci = Tpi; tco = Tpo; }

        //  the process side
        Side& P = processInTubes ? tube : shell;
        P.name = "process";
        ExchangerSide& XP = processInTubes ? xTube : xShell;
        XP.role   = "process";
        if (pcp && pcp->sensible)
        {
            //  A SUBCOOLING ZONE (C539): the column's condensate, one liquid
            //  cooled with no phase change -- a single-phase film by the
            //  declared correlation, as a flowsheet cooler's.
            if (!(pcp->mdot > 0.0))
                throw std::runtime_error(who + ": the subcooling zone carries"
                    " no condensate flow.");
            FluidState fs;
            fs.label  = pcp->label;
            fs.T      = 0.5 * (Tpi + Tpo);
            fs.P      = pcp->P;
            fs.z      = pcp->z;
            fs.mdot   = pcp->mdot;
            fs.vapour = false;
            P.film = P.hydraulic = price(tp, fs, !cooling, who);
            P.Tprops = fs.T;
            requireCorr(P, processInTubes ? "tubeSide" : "shellSide");
            XP.regime = "liquid";
            char nb[700];
            std::snprintf(nb, sizeof(nb),
                "process side (%s) is a LIQUID cooled %.2f -> %.2f K with no"
                " phase change, %.4g kg/s, priced at the mean %.2f K as ONE"
                " liquid at the condensate's overall composition (a condensate"
                " that has split in two layers is NOT priced layer by layer);"
                " %s",
                pcp->label.c_str(), static_cast<double>(Tpi),
                static_cast<double>(Tpo), static_cast<double>(pcp->mdot),
                static_cast<double>(fs.T), pcp->source.c_str());
            notes.push_back(nb);
        }
        else if (pcp)
            phaseChangeSide(P, XP, processInTubes);
        else
        {
            const ProcessStream& in  = streamOf(fu->ins[0]);
            const ProcessStream& out = streamOf(fu->outs[0]);
            ProcessSide ps = processSide(tp, in, out, cooling, "process side", who);
            condensing = ps.condensing;
            P.film      = price(tp, ps.film,      !cooling, who);
            P.hydraulic = price(tp, ps.hydraulic, !cooling, who);
            P.Tprops    = ps.film.T;
            requireCorr(P, processInTubes ? "tubeSide" : "shellSide");
            notes.push_back(ps.note);
            XP.inlet  = fu->ins[0];
            XP.outlet = fu->outs[0];
            XP.regime = ps.condensing ? "condensing"
                      : (ps.film.vapour ? "gas" : "liquid");
        }

        //  the utility side
        if (!(ut.dutyPerKg > 0.0))
            throw std::runtime_error(who + ": utility '" + uName + "' declares"
                " no `dutyPerKg`, so its flow cannot be formed from the duty.");
        mdotUtility = Qw / ut.dutyPerKg;                        // kg/s
        Side& Uside = processInTubes ? shell : tube;
        const char* ublock = processInTubes ? "shellSide" : "tubeSide";
        Uside.name = "utility " + uName;
        ExchangerSide& XU = processInTubes ? xShell : xTube;
        XU.role    = "utility";
        XU.utility = uName;
        XU.Tin     = ut.T_in;
        XU.Tout    = ut.T_out;
        XU.regime  = ut.mechanism == "evaporation"  ? "boils"
                   : ut.mechanism == "condensation" ? "condenses"
                   : (ut.state.find("iquid") == std::string::npos ? "gas"
                                                                  : "liquid");
        if (ut.mechanism == "sensible")
        {
            if (dg->found("utilitySideFilm"))
                throw std::runtime_error(who + ": `utilitySideFilm` is"
                    " declared for utility '" + uName + "', which is SENSIBLE"
                    " -- its film is COMPUTED from its flow and properties;"
                    " a typed coefficient beside it would be a second home.");
            if (!ut.thermophysicalSystem)
                throw std::runtime_error(who + ": utility '" + uName + "' declares"
                    " no `thermophysicalSystem {}` in its record, so its density,"
                    " viscosity, conductivity and heat capacity cannot be"
                    " evaluated -- and none is invented.  Add the block to"
                    " data/standards/utilities/" + uName + ".dat (the case"
                    " grammar of constant/thermoPhysPropDict).");
            if (!result.thermoForSystem)
                throw std::runtime_error(who + ": this run cannot build the"
                    " utility's declared system (only choupoSolve can).");
            std::shared_ptr<const ThermoPackage> upkg;
            try { upkg = result.thermoForSystem(ut.thermophysicalSystem); }
            catch (const std::exception& e)
            {
                rethrowHardRefusal();   // C398 TG-01: a hard refusal is never a number
                throw std::runtime_error(who + ": the thermophysical system"
                    " utility '" + uName + "' declares could not be built: "
                    + e.what());
            }
            if (!upkg || upkg->n() != 1)
                throw std::runtime_error(who + ": utility '" + uName + "' must"
                    " declare ONE component in its thermophysicalSystem -- a"
                    " utility mixture is not priced by this route.");
            FluidState us;
            us.label  = "utility side (" + uName + ")";
            us.T      = 0.5 * (ut.T_in + ut.T_out);
            us.P      = ut.P;
            us.z      = sVector(1, 1.0);
            us.mdot   = mdotUtility;
            us.vapour = (ut.state.find("iquid") == std::string::npos);
            Uside.film = Uside.hydraulic = price(*upkg, us, cooling, who);
            Uside.Tprops = us.T;
            requireCorr(Uside, ublock);
            char nb[260];
            std::snprintf(nb, sizeof(nb),
                "utility %s (%s, %s) %.4g kg/s = |Q|/dutyPerKg, priced at the"
                " mean of its supply and return (%.2f K) and its header"
                " pressure by the system its own record declares",
                uName.c_str(), ut.componentsList.empty() ? "?"
                    : ut.componentsList.front().c_str(),
                us.vapour ? "gas" : "liquid",
                static_cast<double>(mdotUtility), static_cast<double>(us.T));
            notes.push_back(nb);
        }
        else if (ut.mechanism == "evaporation" || ut.mechanism == "condensation")
        {
            //  A CONDENSING UTILITY OUTSIDE THE TUBES IS COMPUTED (C539):
            //  Nusselt's laminar film on the tubes' outside, as the column's
            //  condenser computes its own.  A typed `utilitySideFilm` is then
            //  an OVERRIDE, announced.  Inside the tubes (a kettle's steam)
            //  and for a boiling utility the coefficient stays declared.
            const bool computable = ut.mechanism == "condensation"
                                 && processInTubes;
            if (!dg->found("utilitySideFilm") && !computable)
                throw std::runtime_error(who + ": utility '" + uName + "' "
                    + (ut.mechanism == "evaporation" ? "BOILS" : "CONDENSES")
                    + " (mechanism " + ut.mechanism + ")"
                    + (ut.mechanism == "evaporation" ? ""
                        : " INSIDE the tubes, a stratified or annular"
                          " two-phase flow that Nusselt's film does not"
                          " describe")
                    + ", and no correlation here computes its film.  Declare"
                      " the coefficient you design on: `utilitySideFilm <h>"
                      " W/m2/K;` in `design {}` -- an author-set value, said"
                      " on the sheet.  (A condensing utility OUTSIDE the"
                      " tubes, `processSide tube;`, is computed.)");
            refuseUnusedCorr(ublock);
            Uside.declaredFilm = true;
            Uside.Tprops = ut.T_in;
            if (!dg->found("utilitySideFilm"))
            {
                DictPtr sys = ut.thermophysicalSystem;
                std::string sysSource = "the system its own record declares";
                if (!sys)
                {
                    if (ut.componentsList.size() != 1
                        || ut.componentsList.front() != ThermoPackage::defaultAqueousSolvent())
                        throw std::runtime_error(who + ": utility '" + uName
                            + "' condenses outside the tubes and its record"
                              " declares no `thermophysicalSystem {}`, so its"
                              " condensate film cannot be priced.  Declare"
                              " `utilitySideFilm <h> W/m2/K;` in `design {}`"
                              " (an author-set override, said on the sheet).");
                    sys = Dictionary::fromString(
                        "recordType thermophysicalPropertySystem;"
                        " schemaVersion 1; components ( water );"
                        " equilibrium { formulation gammaPhi;"
                        " liquid { activityModel ideal; standardState"
                        " pureLiquid; } vapour { fugacityModel idealGas; } }"
                        " pureFluids { water { method IF97; } }",
                        "<condensing steam: water by IF97>");
                    sysSource = "water by IF97 (its record declares"
                                " `components ( water )` and no system)";
                }
                if (!result.thermoForSystem)
                    throw std::runtime_error(who + ": this run cannot build the"
                        " utility's fluid (only choupoSolve can).");
                try { steamPkg = result.thermoForSystem(sys); }
                catch (const std::exception& e)
                {
                    rethrowHardRefusal();
                    throw std::runtime_error(who + ": the fluid of utility '"
                        + uName + "' could not be built: " + e.what());
                }
                if (!steamPkg || steamPkg->n() != 1)
                    throw std::runtime_error(who + ": utility '" + uName
                        + "' must be ONE component for its film to be computed.");
                PhaseChangeHTC::registerBuiltins();     // idempotent
                steamFilm = std::make_unique<PcFilm>();
                steamFilm->boiling = false;
                steamFilm->model = PhaseChangeHTC::New("NusseltFilm");
                steamFilm->modelName = "NusseltFilm";
                steamFilm->tp = steamPkg.get();
                steamFilm->who = who;
                steamFilm->P = ut.P;
                steamFilm->z = sVector(1, 1.0);
                //  a vertical thermosiphon's shell holds vertical tubes;
                //  every other bundle here is horizontal
                steamFilm->orientation = (pcp && pcp->boiling)
                    ? "verticalTube" : "horizontalTube";
                steamFilm->Tsat = ut.T_in;
                steamFilm->hfg = ut.dutyPerKg;
                steamFilm->rho_v = ut.P * steamPkg->comp(0).MW() / 1000.0
                                 / (constant::R * ut.T_in);
                steamSource = sysSource;
                Uside.utilityFilmComputed = true;
                Uside.hDeclared = 0.0;      // the search sets it (evaluate)
            }
            else
            {
            Uside.hDeclared = dg->lookupScalar("utilitySideFilm",
                                               Dims::heatTransfer_h);
            if (!(Uside.hDeclared > 0.0))
                throw std::runtime_error(who + ": `utilitySideFilm` must be > 0.");
            if (computable)
                std::cout << "  [design] shellTubeHX '" << (equipmentTag.empty()
                        ? unitName : unitName + "/" + equipmentTag)
                    << "': `utilitySideFilm` is DECLARED and OVERRIDES the"
                       " Nusselt film this route computes for utility '"
                    << uName << "' condensing outside the tubes -- delete the"
                       " key to have it computed.\n";
            char nb[240];
            std::snprintf(nb, sizeof(nb),
                "utility %s %s at %.2f K, %.4g kg/s = |Q|/dutyPerKg; its film"
                " coefficient %.0f W/m2/K is DECLARED (author-set, no"
                " correlation) and no utility-side pressure drop is computed",
                uName.c_str(), ut.mechanism == "evaporation" ? "boils"
                                                             : "condenses",
                static_cast<double>(ut.T_in), static_cast<double>(mdotUtility),
                static_cast<double>(Uside.hDeclared));
            notes.push_back(nb);
            }
        }
        else
            throw std::runtime_error(who + ": utility '" + uName + "' has"
                " mechanism '" + ut.mechanism + "', which no exchanger film"
                " describes.");
        basisFluids = pcp
          ? (pcp->sensible
            ? "process on the " + where + " side, a LIQUID priced by the case's"
              " package (density, viscosity and conductivity on its liquid"
              " routes, heat capacity the derivative of its liquid enthalpy)"
            : "process on the " + where + " side, a PHASE-CHANGE film whose"
            " liquid is priced by the case's package (density on its liquid"
            " route, heat capacity the derivative of its liquid enthalpy,"
            " viscosity and conductivity from its declared LIQUID transport"
            " models)")
          : "process on the " + where + " side, priced by the case's"
            " package (density on its phase route, heat capacity the"
            " derivative of its enthalpy, DILUTE-gas viscosity and"
            " conductivity from its declared transport models -- no"
            " dense-gas correction)";
    }
    else
    {
        //  ================== two process streams (an interchanger) =========
        if (designRules->found("utility"))
            throw std::runtime_error(who + ": a two-stream exchanger has no"
                " utility -- both sides are process streams.  Delete"
                " `utility`.");
        if (dg->found("utilitySideFilm") || dg->found("processSide"))
            throw std::runtime_error(who + ": `utilitySideFilm` /"
                " `processSide` belong to a one-stream design; a two-stream"
                " exchanger names the stream in its tubes: `tubeStream"
                " <inlet>;`.");
        const std::string tubeName = dg->lookupWord("tubeStream");
        int ti = -1;
        for (std::size_t i = 0; i < 2; ++i)
            if (fu->ins[i] == tubeName) ti = static_cast<int>(i);
        if (ti < 0)
            throw std::runtime_error(who + ": `tubeStream " + tubeName + ";`"
                " names neither inlet ('" + fu->ins[0] + "', '" + fu->ins[1]
                + "').");
        const ProcessStream& i0 = streamOf(fu->ins[0]);
        const ProcessStream& o0 = streamOf(fu->outs[0]);
        const ProcessStream& i1 = streamOf(fu->ins[1]);
        const ProcessStream& o1 = streamOf(fu->outs[1]);
        const bool hot0 = (i0.T >= i1.T);
        const ProcessStream& hi = hot0 ? i0 : i1;
        const ProcessStream& ho = hot0 ? o0 : o1;
        const ProcessStream& ci = hot0 ? i1 : i0;
        const ProcessStream& co = hot0 ? o1 : o0;
        Thi = hi.T; Tho = ho.T; tci = ci.T; tco = co.T;
        const scalar dT1 = Thi - tco, dT2 = Tho - tci;
        if (dT1 <= 0.0 || dT2 <= 0.0)
            throw std::runtime_error(who + ": the unit's own terminal"
                " temperatures cross for a counter-current exchanger (hot "
                + std::to_string(Thi) + " -> " + std::to_string(Tho)
                + " K, cold " + std::to_string(tci) + " -> "
                + std::to_string(tco) + " K).");
        LMTD = counterCurrentLMTD(dT1, dT2);
        const ProcessSide hs = processSide(tp, hi, ho, true,  "hot side",  who);
        const ProcessSide cs = processSide(tp, ci, co, false, "cold side", who);
        if (hs.condensing)
            throw std::runtime_error(who + ": the hot side condenses; the"
                " two-stream design route is single-phase only.");
        const bool hotInTubes = ((ti == 0) == hot0);
        Side& H = hotInTubes ? tube : shell;
        Side& C = hotInTubes ? shell : tube;
        H.name = "hot " + hi.name;  C.name = "cold " + ci.name;
        H.film = H.hydraulic = price(tp, hs.film, false, who);
        C.film = C.hydraulic = price(tp, cs.film, true,  who);
        H.Tprops = hs.film.T;  C.Tprops = cs.film.T;
        requireCorr(tube,  "tubeSide");
        requireCorr(shell, "shellSide");
        notes.push_back(hs.note);
        notes.push_back(cs.note);
        {
            const std::size_t h = hot0 ? 0 : 1, c = 1 - h;
            ExchangerSide& XH = hotInTubes ? xTube : xShell;
            ExchangerSide& XC = hotInTubes ? xShell : xTube;
            XH.role = "hot";   XH.inlet = fu->ins[h];  XH.outlet = fu->outs[h];
            XH.regime = hs.film.vapour ? "gas" : "liquid";
            XC.role = "cold";  XC.inlet = fu->ins[c];  XC.outlet = fu->outs[c];
            XC.regime = cs.condensing ? "condensing"
                      : (cs.film.vapour ? "gas" : "liquid");
        }
        basisFluids = tubeName + " in the tubes; both streams priced by the"
            " case's package (density on its phase route, heat capacity the"
            " derivative of its enthalpy, DILUTE-gas viscosity and"
            " conductivity from its declared transport models -- no"
            " dense-gas correction)";
        //  THE UNIT'S OWN RATING, published BESIDE the design and not
        //  replacing it: the flowsheet's answer was formed on these.
        auto kIt = result.kpis.find(unitName);
        if (kIt != result.kpis.end())
        {
            if (kIt->second.count("area")) A_rated = kIt->second.at("area");
            if (kIt->second.count("U"))    U_rated = kIt->second.at("U");
        }
    }

    //  ---- the LMTD correction ----------------------------------------------
    shellTubeDesign::LmtdCorrection Fc;
    if (b.passes >= 2)
    {
        Fc = shellTubeDesign::oneTwoCorrection(Thi, Tho, tci, tco);
        if (!Fc.feasible)
            throw std::runtime_error(who + ": one shell with " + std::to_string(
                b.passes) + " tube passes cannot deliver these terminal"
                " temperatures (hot " + std::to_string(Thi) + " -> "
                + std::to_string(Tho) + " K, cold " + std::to_string(tci)
                + " -> " + std::to_string(tco) + " K): the 1-2 correction F"
                " has no value (a temperature cross inside the shell).  Declare"
                " `tubePasses 1;` (a single pass, counter-current, F = 1),"
                " with `shellsInSeries <n>;` if one shell is too long.");
    }
    const scalar F = Fc.F;

    //  ---- the design search -------------------------------------------------
    struct Eval
    {
        int N = 0;
        scalar Ds = 0, B = 0, h_t = 0, h_s = 0, A = 0;
        TubeSideState  t;
        ShellSideState s;
        Resistances    r;
        PcState        pc;           // the phase-change film, when one (C124)
        PcState        steam;        // a condensing utility's film (C539)
    };
    auto evaluateOnce = [&](int N) -> Eval
    {
        Eval e;
        e.N  = N;
        e.Ds = shellTubeDesign::shellFromTubes(b, N);
        e.B  = baffleRatio * e.Ds;
        if (tube.pc) {}
        else if (tube.declaredFilm) e.h_t = tube.hDeclared;
        else
        {
            e.t = shellTubeDesign::tubeSide(b, N, tube.film, *tube.corr);
            e.h_t = e.t.film.h;
        }
        if (shell.pc) {}
        else if (shell.declaredFilm) e.h_s = shell.hDeclared;
        else
        {
            e.s = shellTubeDesign::shellSide(b, e.Ds, e.B, shell.film, *shell.corr);
            e.h_s = e.s.film.h;
        }
        if (tube.pc && tube.pc->flow)
        {
            //  the vertical thermosiphon: its loop, then its film (C565)
            const scalar hs = e.h_s;
            e.pc = thermosiphonAt(*tube.pc, b, N, Qw, F * LMTD,
                [&](scalar h)
                { return shellTubeDesign::overall(b, h, hs, RfTube, RfShell).U; });
            e.h_t = e.pc.h > 0.0 ? e.pc.h : 1.0e-30;
        }
        else if (tube.pc || shell.pc)
        {
            //  everything but the phase-change film, then its root (C124)
            const scalar inf = 1.0e300;
            const Resistances rest = shellTubeDesign::overall(b,
                tube.pc ? inf : e.h_t, shell.pc ? inf : e.h_s, RfTube, RfShell);
            const bool inTubes = static_cast<bool>(tube.pc);
            e.pc = solvePhaseChange(inTubes ? *tube.pc : *shell.pc, b, inTubes,
                                    e.Ds, rest.U, F * LMTD);
            (inTubes ? e.h_t : e.h_s) = e.pc.h;
        }
        e.r = shellTubeDesign::overall(b, e.h_t, e.h_s, RfTube, RfShell);
        e.A = nShells * shellTubeDesign::outsideArea(b, N);   // all shells
        return e;
    };
    //  A CONDENSING UTILITY'S FILM (C539) depends on its own film
    //  temperature difference, dT = q / h on the tubes' outside, and q is
    //  what the bundle transfers with that h: a fixed point (h goes as
    //  dT^-1/4, so direct substitution contracts).
    auto evaluate = [&](int N) -> Eval
    {
        if (!steamFilm) return evaluateOnce(N);
        const scalar dTm = F * LMTD;
        int rows = 1;
        if (steamFilm->orientation == "horizontalTube")
        {
            const scalar Db = shellTubeDesign::shellFromTubes(b, N)
                            - shellTubeDesign::shellClearance;
            const scalar pv = b.triangular ? std::sqrt(3.0) * b.pitch : b.pitch;
            rows = std::max(1, static_cast<int>(std::lround(Db / pv)));
        }
        scalar dT = 0.1 * dTm;
        Eval e;
        PcState st;
        for (int it = 0; it < 100; ++it)
        {
            st = phaseChangeAt(*steamFilm, b, rows, dT);
            shell.hDeclared = st.h;
            e = evaluateOnce(N);
            const scalar q = (tube.pc && tube.pc->flow)
                ? e.pc.Qdelivered / e.A : e.r.U * dTm;        // W/m2 outside
            const scalar dTn = std::min(dTm, std::max(1.0e-6 * dTm, q / st.h));
            const bool done = std::abs(dTn - dT) <= 1.0e-10 * dTm;
            dT = dTn;
            if (done) break;
        }
        e.steam = st;
        return e;
    };
    const bool thermosiphonDesign = tube.pc && tube.pc->flow;
    auto delivered = [&](int perPass) -> scalar
    {
        const Eval e = evaluate(perPass * b.passes);
        if (thermosiphonDesign) return e.pc.Qdelivered;          // W
        return e.r.U * F * LMTD * e.A;                           // W
    };
    //  ---- C503: FROM THE CALCULATED TO THE BOUGHT (opt-in) ---------------
    //  `design { margin { area <fraction>; reason "..."; } stock { source
    //  "..."; reason "..."; tubeLengths ( { length <m>; } ... ); shellIDs (
    //  { insideDiameter <m>; } ... ); } }`.  Neither block declared: nothing
    //  below changes the design, which is the one it always was.  The margin
    //  is a DECISION (an uncertainty the case names in `reason`), the stock
    //  list is the case's own with its source -- the engine ships no vendor
    //  table.
    bool   haveMargin = false;
    scalar marginArea = 0.0;
    if (dg->found("margin"))
    {
        const DictPtr mg = dg->subDict("margin");
        if (!mg->found("area"))
            throw std::runtime_error(who + ": `design { margin { area"
                " <fraction>; } }` is not declared.");
        if (!mg->found("reason") || mg->lookupWord("reason").empty())
            throw std::runtime_error(who + ": `design { margin { reason"
                " \"...\"; } }` is not declared -- a margin is chosen for an"
                " uncertainty, and the reason names it.");
        marginArea = mg->lookupScalar("area");
        if (!(marginArea >= 0.0) || marginArea > 2.0)
            throw std::runtime_error(who + ": `margin { area }` is a fraction"
                " of the calculated area, 0 <= area <= 2 (0.10 is ten percent);"
                " got " + std::to_string(marginArea) + ".");
        haveMargin = true;
    }
    std::vector<scalar> stockLengths, stockShells;
    if (dg->found("stock"))
    {
        const DictPtr sk = dg->subDict("stock");
        for (const char* k : { "source", "reason" })
            if (!sk->found(k) || sk->lookupWord(k).empty())
                throw std::runtime_error(who + ": `design { stock { " + k
                    + " \"...\"; } }` is not declared -- a stock list the case"
                      " declares carries where it came from and why.");
        if (sk->hasDictList("tubeLengths"))
            for (const DictPtr& t : sk->lookupDictList("tubeLengths"))
            {
                if (!t->found("length"))
                    throw std::runtime_error(who + ": a stock tube length"
                        " declares `length <m>;`.");
                const scalar L = t->lookupScalar("length", Dims::length);
                if (!(L > 0.0))
                    throw std::runtime_error(who + ": a stock tube length"
                        " must be positive.");
                stockLengths.push_back(L);
            }
        if (sk->hasDictList("shellIDs"))
            for (const DictPtr& t : sk->lookupDictList("shellIDs"))
            {
                if (!t->found("insideDiameter"))
                    throw std::runtime_error(who + ": a stock shell declares"
                        " `insideDiameter <m>;`.");
                const scalar D = t->lookupScalar("insideDiameter", Dims::length);
                if (!(D > 0.0))
                    throw std::runtime_error(who + ": a stock shell inside"
                        " diameter must be positive.");
                stockShells.push_back(D);
            }
        if (stockLengths.empty() && stockShells.empty())
            throw std::runtime_error(who + ": `stock {}` lists no tubeLengths"
                " and no shellIDs.");
        std::sort(stockLengths.begin(), stockLengths.end());
        std::sort(stockShells.begin(), stockShells.end());
    }
    const bool bought = haveMargin || !stockLengths.empty() || !stockShells.empty();

    //  the CALCULATED design: the smallest bundle that just delivers the duty
    const int perPass0 = shellTubeDesign::smallestCount(delivered, Qw);
    if (thermosiphonDesign && !(delivered(perPass0) >= Qw))
        throw std::runtime_error(who + ": the thermosiphon's loop delivers the"
            " duty at NO tube count up to "
            + std::to_string(perPass0 * b.passes) + " -- either the pressure"
            " balance has no root below an exit vapour fraction of 0.98 (the"
            " inlet or the return line cannot carry the circulation that the"
            " vapour rate |Q|/h_fg needs: enlarge it), or the sensible zone"
            " takes the whole driving force (a hotter utility, or shorter"
            " tubes).");
    if (!(delivered(perPass0) >= Qw))
        throw std::runtime_error(who + ": no bundle of up to "
            + std::to_string(perPass0 * b.passes) + " tubes delivers the duty"
              " -- the declared geometry cannot serve it.");
    const Eval e0 = evaluate(perPass0 * b.passes);
    const scalar A_calculated = thermosiphonDesign
        ? e0.A * Qw / e0.pc.Qdelivered : Qw / (e0.r.U * F * LMTD);
    const scalar L_declared = b.tubeLength;

    //  the REQUIRED design: the duty times (1 + margin), on each stock length
    //  the case lists (the declared length when it lists none); the BOUGHT one
    //  is the listing's smallest installed area, the shorter length on a tie
    const scalar target = Qw * (1.0 + marginArea);
    int perPass = perPass0;
    if (bought)
    {
        const std::vector<scalar> lengths = stockLengths.empty()
            ? std::vector<scalar>{ L_declared } : stockLengths;
        scalar bestA = -1.0, bestL = L_declared;
        int bestPer = perPass0;
        for (const scalar L : lengths)
        {
            b.tubeLength = L;
            const int per = shellTubeDesign::smallestCount(delivered, target);
            if (!(delivered(per) >= target)) continue;
            const scalar A = evaluate(per * b.passes).A;
            if (bestA < 0.0 || A < bestA * (1.0 - 1.0e-9))
            {
                bestA = A; bestL = L; bestPer = per;
            }
        }
        if (bestA < 0.0)
            throw std::runtime_error(who + ": no stock tube length delivers the"
                " duty with the declared margin -- the declared geometry cannot"
                " serve it.");
        b.tubeLength = bestL;
        perPass = bestPer;
    }
    const Eval e = evaluate(perPass * b.passes);
    const scalar U = e.r.U;
    const scalar A_required = bought ? A_calculated
        : thermosiphonDesign ? e.A * Qw / e.pc.Qdelivered
        : Qw / (U * F * LMTD);
    const scalar overdesign = e.A / A_required - 1.0;
    //  WHAT THE BOUGHT BUNDLE ITSELF NEEDS (C1043).  A_calculated is the need of the bundle at the DECLARED
    //  tube length; a stock length changes the tube count, the shell and with them U, so with a small margin
    //  the installed area can lie under A_calculated and still deliver the duty.
    const bool otherLength = bought && std::abs(b.tubeLength - L_declared) > 1.0e-9 * L_declared;
    const scalar A_neededBought = thermosiphonDesign ? e.A * Qw / e.pc.Qdelivered : Qw / (U * F * LMTD);
    scalar shellBought = 0.0;
    if (!stockShells.empty())
    {
        for (const scalar D : stockShells)
            if (D >= e.Ds * (1.0 - 1.0e-12)) { shellBought = D; break; }
        if (!(shellBought > 0.0))
            throw std::runtime_error(who + ": the bundle needs a shell of "
                + std::to_string(e.Ds) + " m inside diameter and the largest"
                " stock shell is " + std::to_string(stockShells.back())
                + " m -- list a larger shell, or shells in series.");
    }

    //  ---- pressure drops (on each side's HYDRAULIC state) ------------------
    //  Per shell from the kernel, times the number of shells in series.
    bool haveTubeDP = false, haveShellDP = false;
    shellTubeDesign::TubePressureDrop  tdp;
    shellTubeDesign::ShellPressureDrop sdp;
    scalar ReTubeHyd = 0.0, ReShellHyd = 0.0;
    if (singlePhase(tube))
    {
        const TubeSideState th = shellTubeDesign::tubeSide(
            b, e.N, tube.hydraulic, *tube.corr);
        tdp = shellTubeDesign::tubePressureDrop(b, tube.hydraulic.rho, th.u,
                                                th.film.Re);
        tdp.dP *= nShells;
        ReTubeHyd = th.film.Re;
        haveTubeDP = true;
    }
    if (singlePhase(shell))
    {
        const ShellSideState sh = shellTubeDesign::shellSide(
            b, e.Ds, e.B, shell.hydraulic, *shell.corr);
        sdp = shellTubeDesign::shellPressureDrop(b, e.Ds, e.B,
                  shell.hydraulic.rho, sh.G, sh.D_e, sh.film.Re);
        sdp.dP *= nShells;
        ReShellHyd = sh.film.Re;
        haveShellDP = true;
    }

    //  ---- validity: announced on the console, the caveat block and the
    //  sheet's basis; never refused (the posture of every correlation here).
    std::vector<std::string> warnings;
    auto warn = [&](const std::string& m)
    {
        warnings.push_back(m);
        AdvisoryLog::instance().add("design", "warning",
            "sizing '" + unitName + "'", m);
        std::cout << "  [validity] shellTubeHX '" << (equipmentTag.empty()
                      ? unitName : unitName + "/" + equipmentTag)
                  << "': " << m << "\n";
    };
    auto fmt = [](const char* f, double v)
    { char b2[256]; std::snprintf(b2, sizeof(b2), f, v); return std::string(b2); };
    if (singlePhase(tube) && !e.t.film.inValidity)
        warn("tube-side " + tube.corr->type() + " outside its window ("
             + tube.corr->validityWindow() + "): " + e.t.film.validityNote
             + fmt(", Re = %.0f", e.t.film.Re));
    if (singlePhase(shell) && !e.s.film.inValidity)
        warn("shell-side " + shell.corr->type() + " outside its window ("
             + shell.corr->validityWindow() + "): " + e.s.film.validityNote
             + fmt(", Re = %.0f", e.s.film.Re));
    if (haveTubeDP && !tdp.inValidity)
        warn("tube-side friction factor 0.079 Re^-0.25 used outside its stated"
             " window Re 4e3-1e5" + fmt(" (Re = %.0f)", ReTubeHyd));
    if (haveShellDP && !sdp.inValidity)
        warn("shell-side Kern friction factor used outside its stated window"
             " Re 400-1e6" + fmt(" (Re = %.0f)", ReShellHyd));
    if (F < 0.75)
        warn(fmt("LMTD correction F = %.3f is below 0.75, the customary floor"
                 " for one shell; more shells in series would be designed", F));
    if (baffleRatio < 0.2 || baffleRatio > 1.0)
        warn(fmt("baffle spacing %.2f x the shell ID is outside the customary"
                 " 0.2-1.0 range", baffleRatio));
    //  ---- the phase-change film: its window, and the reboiler's ceiling ----
    const PcFilm* pcf = tube.pc ? tube.pc.get() : shell.pc.get();
    scalar qCHF = 0.0, qCHFtube = 0.0, phiB = 1.0;
    KettleSpace kettle;
    if (pcf)
    {
        int nComp = 0;
        for (scalar zi : pcf->z) if (zi > 1.0e-6) ++nComp;
        if (!pcf->boiling && !e.pc.r.valid)
            warn("condensing film: " + e.pc.r.validityNote);
        if (pcf->flow)
        {
            if (nComp > 1 && pcf->mixture == "none")
                warn(fmt("the boiling liquid is a MIXTURE (%.0f components"
                         " above 1e-6): Forster-Zuber's nucleate term is a"
                         " pure-fluid correlation and a mixture's is LOWER --"
                         " not credited, so this design is NOT on the safe"
                         " side", nComp)
                     + "; `mixtureCorrection Palen;` in `boiling {}` applies"
                       " Palen's mixture factor on Mostinski's coefficient"
                       " in its place");
        }
        else if (nComp > 1 && pcf->boiling && pcf->reduced)
        {
            if (pcf->mixture == "none")
                warn(fmt("the boiling pool is a MIXTURE (%.0f components above"
                         " 1e-6) and `mixtureCorrection none;` credits no"
                         " mixture effect: a mixture's nucleate coefficient is"
                         " LOWER, so this design is NOT on the safe side", nComp));
        }
        else if (nComp > 1)
            warn(std::string(pcf->boiling
                ? "the boiling pool is a MIXTURE: Rohsenow is a pure-fluid"
                  " correlation, and a mixture's nucleate flux is LOWER"
                  " (the more volatile component is depleted at the surface)"
                  " -- not credited, so this design is NOT on the safe side"
                : "the condensing vapour is a MIXTURE: its vapour-side"
                  " resistance (sensible cooling and diffusion) is not"
                  " credited, so this design is NOT on the safe side")
                + fmt(" (%.0f components above 1e-6)", nComp));
        if (pcf->flow)
        {
            const thermosiphon::LoopResult& lp = e.pc.loop;
            qCHF = qCHFtube = thermosiphon::palenCriticalFlux(b.tubeID,
                b.tubeLength, pcf->Pc, e.pc.P_C);
            if (!(lp.Re_t >= 3000.0))
                throw std::runtime_error(who + fmt(": the all-liquid Reynolds"
                    " number in the tubes is %.0f", lp.Re_t) + ", below the"
                    " 3000 at which the tube friction factor of the loop's"
                    " pressure balance starts (and Chen's convective term is"
                    " turbulent) -- the circulation is too slow for this"
                    " method.  Fewer or narrower tubes, or larger lines.");
            if (!(lp.Gt < lp.G_mist))
                throw std::runtime_error(who + fmt(": the tube mass flux %.4g"
                    " kg/s/m2", lp.Gt) + fmt(" is at or above Fair's mist-flow"
                    " limit %.4g kg/s/m2", lp.G_mist) + fmt(" (2.44e3 X_tt at"
                    " the exit vapour fraction %.3f)", lp.xe) + " -- the wall"
                    " dries out.  Lower the exit vapour fraction: larger"
                    " lines, or shorter tubes.");
            if (!(e.pc.q_outside < qCHF))
                throw std::runtime_error(who + fmt(": the design flux %.4g"
                    " W/m2", e.pc.q_outside) + fmt(" is at or above Palen's"
                    " critical heat flux of a vertical thermosiphon %.4g W/m2",
                    qCHF) + " -- name a colder heating utility.");
            if (lp.xe > 0.30)
                warn(fmt("exit vapour fraction %.3f is above the 0.25-0.30"
                         " recommended for organic liquids (0.10 for water) in"
                         " a thermosiphon", lp.xe));
            if (e.pc.chen.ReTwoPhase > 4.0e5)
                warn(fmt("Chen's two-phase Reynolds number %.3g is beyond the"
                         " range where the fit of his suppression-factor"
                         " figure follows the curve (it falls below it)",
                         e.pc.chen.ReTwoPhase));
            AdvisoryLog::instance().add("design", "info",
                "sizing '" + unitName + "/" + equipmentTag + "'",
                "the thermosiphon is designed on ONE boiling zone with"
                " constant properties and Fair's average vapour fractions (a"
                " hand method); a zone-by-zone integration would differ");
        }
        else if (pcf->boiling)
        {
            PhaseChangeContext c;
            c.h_fg = pcf->hfg;  c.rho_v = pcf->rho_v;  c.rho_l = pcf->sat.rho;
            c.sigma = pcf->sigma;  c.gravity = 9.81;
            qCHF = qCHFtube = pcf->chf->evaluate(c).q_CHF;
            if (pcf->reduced)
            {
                //  PALEN'S BUNDLE CRITICAL FLUX (Serth & Lestina 2014 eq.
                //  9.24): q_c,bundle = q_c,tube phi_b, phi_b = min(1, 3.1
                //  psi_b), psi_b = pi D_b L / A = D_b / (N d_o).
                if (pcf->bundlePalen)
                {
                    const scalar psi = (e.Ds - shellTubeDesign::shellClearance)
                                     / (e.N * b.tubeOD);
                    phiB = std::min(1.0, 3.1 * psi);
                    qCHF = qCHFtube * phiB;
                    if (phiB < 0.1 && e.pc.q > 0.5 * qCHF)
                        warn(fmt("bundle factor phi_b %.3f is below 0.1 and"
                                 " the flux is above half the bundle's critical"
                                 " heat flux: vapour release lanes are"
                                 " recommended (Palen 1988)", phiB));
                }
                if (!e.pc.r.valid)
                    warn("boiling film: " + e.pc.r.validityNote);
                kettle = kettleVapourSpace(shell.film.mdot / nShells,
                    b.tubeLength, e.Ds, pcf->froth, pcf->rho_v, pcf->sat.rho,
                    pcf->sigma);
                AdvisoryLog::instance().add("design", "info",
                    "sizing '" + unitName + "/" + equipmentTag + "'",
                    "the reboiler's nucleate coefficient is " + pcf->modelName
                    + "'s, a reduced-pressure correlation with no surface"
                      " data: INDICATIVE (" + e.pc.r.validityNote + ")");
            }
            else
            AdvisoryLog::instance().add("design", "info",
                "sizing '" + unitName + "/" + equipmentTag + "'",
                "the reboiler's nucleate flux is Rohsenow's, INDICATIVE"
                " +/-100 % (C_sf is surface-finish laboratory data); the"
                " reliable figure is its distance from the Zuber critical heat"
                " flux");
            if (!(e.pc.q < qCHF))
                throw std::runtime_error(who + fmt(": the design flux"
                    " %.4g W/m2", e.pc.q) + " is at or above the"
                    + std::string(phiB < 1.0 ? " bundle's (Zuber x phi_b)"
                                             : " Zuber")
                    + fmt(" critical heat flux %.4g W/m2", qCHF)
                    + fmt(" (%.3f x)", e.pc.q / qCHF) + " -- BURNOUT: above it"
                    " the surface blankets in vapour, the wall temperature jumps"
                    " and the kettle is not a reboiler.  The flux is U F LMTD,"
                    " set by the TEMPERATURES and the resistances and NOT by the"
                    " area, so adding tubes does not lower it: name a colder"
                    " heating utility (a lower steam level).");
        }
    }
    if (condensing)
        AdvisoryLog::instance().add("design", "info", "sizing '" + unitName + "'",
            "a condensing duty designed on the gas film of the vapour that"
            " leaves (the condensate film is not credited): the area is on the"
            " safe side, and the pressure drop is a single-phase estimate");

    //  ---- the record ---------------------------------------------------------
    auto filmWord = [](const Side& s)
    {
        return s.pc ? (s.pc->flow ? std::string("Chen") : s.pc->model->type())
             : s.utilityFilmComputed ? std::string("NusseltFilm")
             : s.declaredFilm ? std::string("DECLARED") : s.corr->type();
    };
    std::ostringstream basis;
    basis << "Kern shell-and-tube DESIGN (" << nShells
          << (nShells == 1 ? " shell, " : " shells in counter-current series, ")
          << b.passes
          << " tube pass" << (b.passes == 1 ? "" : "es") << ", " << pattern
          << " pitch): the smallest N with U F LMTD n_shells pi d_o L N >= |Q|, U on"
             " the outside area from the " << filmWord(tube)
          << " tube film, the " << filmWord(shell)
          << " shell film, the wall and the DECLARED fouling; "
          << (b.passes < 2 ? "F = 1 (one tube pass, counter-current)"
              : (Fc.R == 0.0 && Fc.S == 0.0)
                ? "F = 1 (one side is isothermal, so the 1-2 arrangement"
                  " costs nothing)"
                : "F of one 1-2 shell (Bowman-Mueller-Nagle 1940)")
          << "; shell ID = Sinnott bundle + "
          << shellTubeDesign::shellClearance * 1000.0
          << (pcf ? " mm; the Kern pressure drop of the single-phase side"
                    " only (a two-phase pressure drop is not modelled); "
                  : " mm; Kern pressure drops; ") << basisFluids;
    if (steamFilm)
    {
        char nb[900];
        std::snprintf(nb, sizeof(nb),
            "utility %s condenses at %.2f K OUTSIDE the tubes, %.4g kg/s ="
            " |Q|/dutyPerKg; its film %.0f W/m2/K is COMPUTED: Nusselt's"
            " laminar film on %s, at the film temperature difference %.3f K"
            " where q/h on the tubes' outside equals what the bundle"
            " transfers, condensate priced at T_sat - dT/2 by %s, h_fg its"
            " record's dutyPerKg, vapour density ideal-gas; waves and"
            " turbulence in the film are NOT credited (the safe side), and no"
            " utility-side pressure drop is computed",
            uName.c_str(), static_cast<double>(steamFilm->Tsat),
            static_cast<double>(mdotUtility), static_cast<double>(e.steam.h),
            steamFilm->orientation == "verticalTube"
                ? "vertical tubes (height = tubeLength)"
                : "horizontal tubes (a vertical tier of N_rows as h_1 N^-1/4)",
            static_cast<double>(e.steam.dT), steamSource.c_str());
        notes.push_back(nb);
    }
    for (const auto& n : notes) basis << "; " << n;
    if (A_rated > 0.0)
        basis << "; COSTED on the DESIGNED area A, not on the unit's own rated"
                 " A_rated: the design delivers the same duty the flowsheet"
                 " converged on, on computed films and declared fouling, while"
                 " A_rated rests on an author-set U the design does not confirm";
    if (nShells > 1)
        basis << "; the " << nShells << " shells are COSTED as ONE item at"
                 " their total area (the cost correlation is per item; " << nShells
              << " separate shells of A/" << nShells << " each would cost more)";
    if (bought)
    {
        basis << "; FROM THE CALCULATED TO THE BOUGHT: calculated area "
              << A_calculated << " m2 (the smallest bundle that delivers the"
              " duty), required with the declared margin "
              << 100.0 * marginArea << " % = "
              << A_calculated * (1.0 + marginArea) << " m2, bought (installed,"
              " and the area the cost is priced on) " << e.A << " m2 = "
              << 100.0 * std::abs(e.A / A_calculated - 1.0)
              << (e.A < A_calculated ? " % BELOW the calculated" : " % above the calculated");
        if (otherLength)
            basis << ", which is the need of tubes of " << L_declared << " m (U " << e0.r.U
                  << " W/m2/K): the bought bundle has tubes of " << b.tubeLength << " m, U " << U
                  << " W/m2/K, and itself needs " << A_neededBought << " m2, so it carries "
                  << 100.0 * (e.A / A_neededBought - 1.0) << " % of spare area";
        basis
              << (stockLengths.empty() ? "" : "; tube length chosen from the"
                  " case's stock list, the smallest installed area")
              << (stockShells.empty() ? "" : "; shell taken from the case's"
                  " stock list (the bundle is not enlarged to fill it)");
    }
    for (const auto& w : warnings) basis << "; WARNING: " << w;

    const scalar pressureDesign = designRules->lookupScalarIn("pressureDesign", Dims::pressure, "bar");
    EquipmentSizing d = exchangerRecord(unitName, Q_kW, U, LMTD, e.A,
                                        pressureDesign, material, basis.str(),
                                        equipmentTag);
    //  the bundle
    d.set("tubeOD",         b.tubeOD,          "m");
    d.set("tubeID",         b.tubeID,          "m");
    d.set("tubeLength",     b.tubeLength,      "m");
    d.set("tubePitch",      b.pitch,           "m");
    d.set("tubePasses",     b.passes,          "-");
    d.set("nTubes",         e.N,               "-");
    d.set("tubesPerPass",   perPass,           "-");
    d.set("shellID",        e.Ds,              "m");
    d.set("shellClearance", shellTubeDesign::shellClearance, "m");
    d.set("baffleSpacing",  e.B,               "m");
    if (haveShellDP) d.set("nBaffles", sdp.nBaffles, "-");
    else d.set("nBaffles", std::max(0, static_cast<int>(
                   std::round(b.tubeLength / e.B)) - 1), "-");
    d.set("wallK",          b.wallK,           "W/m/K");
    //  the films
    d.set("mdot_tube",      tube.declaredFilm ? mdotUtility : tube.film.mdot, "kg/s");
    d.set("T_tube_props",   tube.pc ? e.pc.Tfilm : tube.Tprops, "K");
    d.set("h_tube",         e.h_t,             "W/m2/K");
    if (singlePhase(tube))
    {
        d.set("u_tube",  e.t.u,        "m/s");
        d.set("Re_tube", e.t.film.Re,  "-");
        d.set("Pr_tube", e.t.film.Pr,  "-");
        d.set("Nu_tube", e.t.film.Nu,  "-");
    }
    d.set("mdot_shell",     shell.declaredFilm ? mdotUtility : shell.film.mdot, "kg/s");
    d.set("T_shell_props",  shell.pc ? e.pc.Tfilm : shell.Tprops, "K");
    d.set("h_shell",        e.h_s,             "W/m2/K");
    if (singlePhase(shell))
    {
        d.set("u_shell",  e.s.u,       "m/s");
        d.set("Re_shell", e.s.film.Re, "-");
        d.set("Pr_shell", e.s.film.Pr, "-");
        d.set("Nu_shell", e.s.film.Nu, "-");
        d.set("D_e",      e.s.D_e,     "m");
    }
    //  the resistances, all on the OUTSIDE area (1/U is their sum)
    d.set("R_film_tube",    e.r.R_inner,       "m2.K/W");
    d.set("R_wall",         e.r.R_wall,        "m2.K/W");
    d.set("R_film_shell",   e.r.R_outer,       "m2.K/W");
    d.set("R_foul_tube",    RfTube,            "m2.K/W");   // on the inside area, as declared
    d.set("R_foul_shell",   RfShell,           "m2.K/W");
    d.set("U_clean",        e.r.U_clean,       "W/m2/K");
    d.set("F",              F,                 "-");
    d.set("shellsInSeries", nShells,           "-");
    d.set("A_required",     A_required,        "m2");
    d.set("overdesign",     overdesign,        "-");
    if (bought)
    {
        //  C503: three numbers side by side -- calculated, required with the
        //  margin, bought (the installed area, which the cost follows)
        d.set("A_calculated",   A_calculated,                      "m2");
        d.set("A_margined",     A_calculated * (1.0 + marginArea), "m2");
        d.set("A_bought",       e.A,                               "m2");
        d.set("A_neededByBought", A_neededBought,                  "m2");
        d.set("designMargin",   marginArea,                        "-");
        d.set("tubeLength_calculated", L_declared,                 "m");
        if (!stockShells.empty())
            d.set("shellID_bought", shellBought,                   "m");
    }
    if (mdotUtility >= 0.0) d.set("mdot_utility", mdotUtility, "kg/s");
    if (haveTubeDP)  d.set("dP_tube",  tdp.dP / 1000.0, "kPa");
    if (haveShellDP) d.set("dP_shell", sdp.dP / 1000.0, "kPa");
    if (A_rated > 0.0) d.set("A_rated", A_rated, "m2");
    if (U_rated > 0.0) d.set("U_rated", U_rated, "W/m2/K");
    //  the phase-change film (C124): every input a reader needs to recompute
    //  the film coefficient, and the flux it carries
    if (pcf)
    {
        d.set("T_process_in",  pcp->T_in,       "K");
        d.set("T_process_out", pcp->T_out,      "K");
        d.set("T_sat",         pcf->Tsat,       "K");
        d.set("h_fg",          pcf->hfg,        "J/kg");
        d.set("rho_l",         e.pc.liq.rho,    "kg/m3");
        d.set("mu_l",          e.pc.liq.mu,     "Pa.s");
        d.set("lambda_l",      e.pc.liq.lambda, "W/m/K");
        d.set("cp_l",          e.pc.liq.cp,     "J/kg/K");
        d.set("rho_v",         pcf->rho_v,      "kg/m3");
        d.set("q_flux",        e.pc.q,          "W/m2");
        if (pcf->boiling)
        {
            d.set("dT_excess",   e.pc.dT,          "K");
            d.set("T_wall",      (pcf->flow ? e.pc.T_C : pcf->Tsat) + e.pc.dT, "K");
            d.set("sigma",       pcf->sigma,       "N/m");
            if (pcf->flow)
            {
                //  every intermediate of the loop and of Chen's film (C565)
                const thermosiphon::LoopResult& lp = e.pc.loop;
                const flowBoiling::ChenResult&  ch = e.pc.chen;
                d.set("inletLineID",        pcf->Din,   "m");
                d.set("inletLineLength",    pcf->Lin,   "m");
                d.set("returnLineID",       pcf->Dex,   "m");
                d.set("returnLineLength",   pcf->Lex,   "m");
                d.set("mu_v",               pcf->mu_v,  "Pa.s");
                d.set("dTdP_sat",           pcf->dTdPsat, "K/Pa");
                d.set("circulationRate",    lp.mi,      "kg/s");
                d.set("exitVapourFraction", lp.xe,      "-");
                d.set("G_tube",             lp.Gt,      "kg/s/m2");
                d.set("Re_tube_liquidOnly", lp.Re_t,    "-");
                d.set("f_tube",             lp.f_t,     "-");
                d.set("f_inletLine",        lp.f_in,    "-");
                d.set("f_returnLine",       lp.f_ex,    "-");
                d.set("h_liquidOnly",       lp.hLO,     "W/m2/K");
                d.set("U_sensible",         lp.U_sensible, "W/m2/K");
                d.set("sensibleFraction",   lp.sensibleFraction, "-");
                d.set("L_sensible",         lp.LBC,     "m");
                d.set("L_boiling",          lp.LCD,     "m");
                d.set("L_boiling_required", e.pc.L_required, "m");
                d.set("Q_sensible",         lp.q_BC / 1000.0, "kW");
                d.set("Q_delivered",        e.pc.Qdelivered / 1000.0, "kW");
                d.set("T_boilingZone",      e.pc.T_C,   "K");
                d.set("P_boilingZone",      e.pc.P_C,   "Pa");
                d.set("dT_m_boiling",       e.pc.dTmBoiling, "K");
                d.set("rho_twoPhase",       lp.rho_tp,  "kg/m3");
                d.set("phi2_LO",            lp.phi2,    "-");
                d.set("phi2_LO_returnLine", lp.phi2_ex, "-");
                d.set("voidFraction_exit",  lp.void_e,  "-");
                d.set("gamma_acceleration", lp.gamma,   "-");
                d.set("dP_liquidLeg",          lp.dP_liquidLeg / 1000.0,        "kPa");
                d.set("dP_static_twoPhase",    lp.dP_staticTwoPhase / 1000.0,   "kPa");
                d.set("dP_acceleration",       lp.dP_acceleration / 1000.0,     "kPa");
                d.set("dP_friction_inletLine", lp.dP_frictionInlet / 1000.0,    "kPa");
                d.set("dP_friction_sensible",  lp.dP_frictionSensible / 1000.0, "kPa");
                d.set("dP_friction_boiling",   lp.dP_frictionBoiling / 1000.0,  "kPa");
                d.set("dP_friction_returnLine", lp.dP_frictionReturn / 1000.0,  "kPa");
                d.set("X_tt_exit",          lp.Xtt_e,   "-");
                d.set("G_mist",             lp.G_mist,  "kg/s/m2");
                d.set("massFluxOverMist",   lp.Gt / lp.G_mist, "-");
                d.set("x_boilingZone",      0.5 * lp.xe, "-");
                d.set("Re_L",               ch.ReL,     "-");
                d.set("Pr_L",               ch.PrL,     "-");
                d.set("h_L",                ch.hL,      "W/m2/K");
                d.set("X_tt",               ch.Xtt,     "-");
                d.set("F_Chen",             ch.F,       "-");
                d.set("Re_twoPhase",        ch.ReTwoPhase, "-");
                d.set("S_Chen",             ch.S,       "-");
                d.set("dP_sat",             e.pc.dT / pcf->dTdPsat, "Pa");
                d.set("h_ForsterZuber",     ch.hFZ,     "W/m2/K");
                if (pcf->mixture == "Palen")
                {
                    //  what replaced Forster-Zuber in h_mic = S h_nb F_m
                    d.set("F_P",            e.pc.r.F_P, "-");
                    d.set("h_nb_Mostinski", e.pc.h_nb,  "W/m2/K");
                    d.set("F_m",            e.pc.F_c,   "-");
                    d.set("boilingRange",   pcf->BR,    "K");
                }
                d.set("h_mic",              ch.h_mic,   "W/m2/K");
                d.set("h_mac",              ch.h_mac,   "W/m2/K");
                d.set("h_boiling",          ch.h,       "W/m2/K");
                d.set("U_boiling",          e.pc.U_boiling, "W/m2/K");
                d.set("q_flux_outside",     e.pc.q_outside, "W/m2");
                d.set("Pc_pseudo",          pcf->Pc,    "Pa");
                d.set("P_reduced",          e.pc.P_C / pcf->Pc, "-");
            }
            else if (pcf->reduced)
            {
                //  every intermediate of h_b = h_nb F_c F_b + h_nc (C565)
                d.set("Pc_pseudo",   pcf->Pc,          "Pa");
                d.set("P_reduced",   e.pc.r.P_r,       "-");
                d.set("molarMass",   pcf->M,           "kg/kmol");
                d.set("F_P",         e.pc.r.F_P,       "-");
                if (pcf->modelName == "Cooper")
                    d.set("roughness_um", pcf->Rp,     "-");
                d.set("h_nb",        e.pc.h_nb,        "W/m2/K");
                d.set("F_b",         e.pc.F_b,         "-");
                d.set("F_c",         e.pc.F_c,         "-");
                d.set("h_nc",        pcf->hnc,         "W/m2/K");
                d.set("h_boiling",   e.pc.h,           "W/m2/K");
                if (pcf->mixture != "none")
                    d.set("boilingRange", pcf->BR,     "K");
                d.set("q_CHF_tube",  qCHFtube,         "W/m2");
                d.set("phi_b",       phiB,             "-");
                //  the kettle's vapour space
                d.set("frothAllowance",          pcf->froth,       "m");
                d.set("vapourLoadingAllowable",  kettle.VL_allow,  "kg/s/m3");
                d.set("domeSegmentAreaRequired", kettle.SA_req,    "m2");
                d.set("kettleShellID",           kettle.D,         "m");
                d.set("domeSegmentArea",         kettle.SA,        "m2");
                d.set("vapourLoading",           kettle.VL,        "kg/s/m3");
                d.set("vapourLoadingOverAllowable",
                      kettle.VL / kettle.VL_allow, "-");
                d.set("u_vapour_surface",        kettle.u_surface, "m/s");
            }
            else
            {
                d.set("Csf",         pcf->Csf,         "-");
                d.set("s_Prandtl",   pcf->sExp,        "-");
            }
            d.set("q_CHF",       qCHF,             "W/m2");
            d.set("fluxOverCHF", (pcf->flow ? e.pc.q_outside : e.pc.q) / qCHF, "-");
        }
        else
        {
            d.set("dT_film",     e.pc.dT,          "K");
            d.set("T_wall",      pcf->Tsat - e.pc.dT, "K");
            d.set("Re_film",     e.pc.r.Re_film,   "-");
            if (pcf->orientation == "horizontalTube")
                d.set("N_rows",  e.pc.rows,        "-");
        }
    }

    //  ---- what flows where, and who chose each key (C51) -----------------
    //  The sheet's `exchanger {}` block: the decisions above, stated as data
    //  so a datasheet draws them instead of parsing the basis.
    auto filmOf = [](ExchangerSide& x, const Side& s)
    {
        x.film = (s.declaredFilm && !s.utilityFilmComputed) ? "declared" : "computed";
        if (s.utilityFilmComputed) x.correlation = "NusseltFilm";
        if (!s.declaredFilm && s.corr) x.correlation = s.corr->type();
    };
    filmOf(xTube, tube);
    filmOf(xShell, shell);
    d.exchanger.tube        = xTube;
    d.exchanger.shell       = xShell;
    d.exchanger.tubePattern = pattern;
    d.exchanger.controlling = e.r.controlling;
    d.exchanger.declared = { "tubeOD", "tubeID", "tubeLength", "tubePitch",
                             "tubePasses", "R_foul_tube", "R_foul_shell",
                             "pressureDesign" };
    if (dg->found("shellsInSeries"))
        d.exchanger.declared.push_back("shellsInSeries");
    if (haveMargin) d.exchanger.declared.push_back("designMargin");
    if (tube.declaredFilm)  d.exchanger.declared.push_back("h_tube");
    if (shell.declaredFilm && !shell.utilityFilmComputed)
        d.exchanger.declared.push_back("h_shell");
    if (pcf && pcf->flow)
    {
        for (const char* k : {"inletLineID", "inletLineLength", "returnLineID",
                              "returnLineLength"})
            d.exchanger.declared.push_back(k);
        if (pcf->BRsource == "declared")
            d.exchanger.declared.push_back("boilingRange");
    }
    else if (pcf && pcf->boiling && pcf->reduced)
    {
        if (pcf->bundlePalen) d.exchanger.declared.push_back("h_nc");
        d.exchanger.declared.push_back("frothAllowance");
        if (pcf->BRsource == "declared")
            d.exchanger.declared.push_back("boilingRange");
    }
    else if (pcp)
    {
        d.set("T_process_in",  pcp->T_in,       "K");
        d.set("T_process_out", pcp->T_out,      "K");
    }
    if (steamFilm)
    {
        d.set("dT_film_utility", e.steam.dT,    "K");
        d.set("T_film_utility",  e.steam.Tfilm, "K");
    }
    else if (pcf && pcf->boiling)
    {
        d.exchanger.declared.push_back("Csf");
        d.exchanger.declared.push_back("s_Prandtl");
    }
    d.exchanger.fromRecord = { "wallK" };
    if (pcp)    // read off the column's own KPIs and products, never typed
        d.exchanger.fromUnit = { "Q_kW", "T_process_in", "T_process_out" };
    if (A_rated > 0.0) d.exchanger.fromUnit.push_back("A_rated");
    if (U_rated > 0.0) d.exchanger.fromUnit.push_back("U_rated");

    char line[560];
    std::snprintf(line, sizeof(line),
        "  [design] shellTubeHX '%s': %d shell(s) of %d tubes (%d x %d passes), shell ID"
        " %.3f m, h_tube %.0f, h_shell %.0f, U %.1f W/m2/K (clean %.1f),"
        " F %.3f, LMTD %.2f K -> A required %.1f m2, installed %.1f m2"
        " (+%.1f %%)%s\n",
        d.itemId().c_str(), nShells, e.N, perPass, b.passes, static_cast<double>(e.Ds),
        static_cast<double>(e.h_t), static_cast<double>(e.h_s),
        static_cast<double>(U), static_cast<double>(e.r.U_clean),
        static_cast<double>(F), static_cast<double>(LMTD),
        static_cast<double>(A_required), static_cast<double>(e.A),
        static_cast<double>(100.0 * overdesign),
        condensing ? "  [condensing: gas-film basis]" : "");
    std::cout << line;
    return { d };
}

} // namespace design
} // namespace

} // namespace Choupo
