/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

#include "ColumnSize.H"
#include "core/DictAudit.H"

#include "DesignDefaults.H"
#include "ShellTubeHX.H"
#include "VesselMechanics.H"
#include "MaterialLimits.H"
#include "core/Advisory.H"
#include "core/Constants.H"
#include "core/RegistryRefusal.H"
#include "thermo/PropertyDomainError.H"
#include "thermo/SaturationCurves.H"
#include "thermo/ThermoPackage.H"
#include "thermo/utility/UtilityCatalogue.H"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <iostream>
#include <map>
#include <sstream>
#include <memory>
#include <stdexcept>
#include <string>
#include <vector>

namespace Choupo {

namespace {

//  AN ITEM THIS RUN COULD NOT BUILD IS SAID BY NAME, AND THE COLUMN GOES ON.
//
//  `SizingPass` catches per UNIT, so throwing from the sizer would lose the
//  shell and the tray stack along with the item that was actually missing an
//  input.  A column that yields four of its five items and names the fifth is
//  strictly more useful than one that yields none -- and the reader is told
//  exactly what to declare, at the moment the gap is found, in the caveat
//  block at the end, and in the result JSON.
void itemNotBuilt(const std::string& unitName,
                  const std::string& item,
                  const std::string& why)
{
    const std::string m =
        "the " + item + " of column '" + unitName + "' was NOT sized: " + why
        + "  Nothing was substituted -- an assumed value here would be priced"
          " into the capital cost as though it were the author's.";
    dictAudit::noteRefusedItem(unitName, m);
    if (AdvisoryLog::instance().add("sizing", "warning",
                                    "distillationColumn '" + unitName + "'", m))
        std::cout << "  [not sized] " << m << "\n";
}

//  Does the case declare EVERY key an item needs?  Reported as the LIST of
//  what is missing, never as the first one found: an author who declares U
//  and forgets LMTD should not have to run twice to learn that.
std::string missingKeys(const DictPtr& d, const std::vector<std::string>& keys)
{
    std::string out;
    for (const auto& k : keys)
        if (!d || !d->found(k)) out += (out.empty() ? "" : ", ") + k;
    return out;
}

//  WHAT THE CONDENSER AND THE REBOILER WORK ACROSS, READ OFF THE COLUMN
//  (2026-10-20, DEV.md 4c C124).  The detailed design needs the process
//  side's temperatures, pressure and composition, and none of them is the
//  author's to type: the column has already decided all four.
//
//    condenser  the overhead vapour enters at the TOP TRAY's temperature
//               (`T_top`: with a total condenser the vapour leaving the top
//               tray has the distillate's composition and is at its DEW
//               point) and leaves as the distillate at ITS bubble point (the
//               distillate stream's own T, `makeDistillate`); pressure and
//               composition the distillate's.
//    reboiler   a pool at the bottoms' bubble point -- the stage list's last
//               stage IS the reboiler, so the bottoms stream's T, P and
//               composition are the pool's; T_in = T_out (a kettle's pool is
//               well mixed at its outlet state; the sensible heating of the
//               liquid arriving from the last tray is not separated out).
//
//  The column's products are its first two outputs (`outputs ( distillate
//  bottoms ... )`; side draws follow them).  Throws a sentence naming what
//  is missing; the caller turns it into a named, not-built item.
ShellTubeHX::PhaseChangeProcess columnProcessSide(const std::string& unitName,
    const std::string& tag, const SimulationResult& result,
    const std::map<std::string, scalar>& k)
{
    const FlatUnit* fu = nullptr;
    for (const auto& u : result.topology) if (u.name == unitName) fu = &u;
    if (!fu || fu->outs.size() < 2)
        throw std::runtime_error("the solved topology does not give the"
            " column's distillate and bottoms streams, so its process side"
            " cannot be read.");
    const bool reb = (tag == "reboiler");
    const std::string& sName = reb ? fu->outs[1] : fu->outs[0];
    auto sIt = result.streams.find(sName);
    if (sIt == result.streams.end())
        throw std::runtime_error("the column's " + std::string(reb ? "bottoms"
            : "distillate") + " stream '" + sName + "' is not in the solved"
            " flowsheet.");
    const ProcessStream& s = sIt->second;

    ShellTubeHX::PhaseChangeProcess p;
    p.boiling = reb;
    p.P = s.P;
    p.z = s.z;
    char b[400];
    if (reb)
    {
        p.label = "the bottoms pool";
        p.T_in = p.T_out = s.T;
        std::snprintf(b, sizeof(b), "the pool's T, P and composition are the"
            " column's bottoms stream '%s' (%.2f K, its bubble point)",
            sName.c_str(), static_cast<double>(s.T));
    }
    else
    {
        auto tIt = k.find("T_top");
        if (tIt == k.end())
            throw std::runtime_error("the column publishes no 'T_top' KPI, so"
                " the temperature at which its overhead vapour enters the"
                " condenser is unknown.");
        p.label = "the overhead vapour";
        p.T_in  = tIt->second;
        p.T_out = s.T;
        //  A PARTIAL CONDENSER (C589 S1): stage 1 IS the condenser and the
        //  distillate leaves it as a saturated VAPOUR at T_1 (= T_top), so
        //  T_in = T_out = T_top would size an isothermal exchanger.  What
        //  enters is the vapour rising from stage 2, at stage 2's
        //  temperature (profile row 2); what leaves is the distillate vapour
        //  plus the reflux, both at T_1 (the stream's T).
        bool partial = false;
        if (k.count("condenserPartial"))   // the DECLARED kind, published by the column
        {
            auto pIt = result.profiles.find(unitName);
            if (pIt != result.profiles.end())
            {
                auto tc = pIt->second.columns.find("T");
                if (tc != pIt->second.columns.end() && tc->second.size() >= 2
                    && tc->second[1] > p.T_out)
                {
                    p.T_in = tc->second[1];
                    partial = true;
                }
            }
        }
        if (partial)
        {
            std::snprintf(b, sizeof(b), "PARTIAL condenser (stage 1): T_in is"
                " the vapour rising from stage 2 (%.2f K, profile row 2),"
                " T_out the distillate vapour's and reflux's T_1 (%.2f K),"
                " P and composition the distillate's ('%s')",
                static_cast<double>(p.T_in), static_cast<double>(p.T_out),
                sName.c_str());
            p.source = b;
            return p;
        }
        std::snprintf(b, sizeof(b), "T_in is the column's T_top KPI (%.2f K,"
            " the top tray: the overhead's dew point), T_out its distillate"
            " stream '%s' (%.2f K, its bubble point), P and composition the"
            " distillate's", static_cast<double>(p.T_in), sName.c_str(),
            static_cast<double>(s.T));
    }
    p.source = b;
    return p;
}

//  THE CONDENSER IN ZONES (C539).  `condenser { zones ( {...} {...} ); }`
//  declares the condenser as exchangers IN SERIES along the column's own
//  condensing curve, each on its own utility:
//
//      zones
//      (
//          { name condense; to saturatedLiquid; utility coolingWater;
//            pressureDesign 6 bar; design { ... } }
//          { name subcool;  to outlet;          utility chilledWater;
//            pressureDesign 6 bar; design { ... } }
//      );
//
//  `to` is WHERE THE ZONE ENDS on the curve, a closed set: `saturatedLiquid`
//  (the overhead's bubble point) or `outlet` (what leaves the condenser: the
//  decanter's temperature, else the distillate's).  The last zone ends at
//  `outlet`; one zone alone is the plain `condenser {}` block.  The curve is
//  the COLUMN's: the overhead vapour at the top tray's temperature (its dew
//  point), its bubble point at the column pressure, the outlet.  Nobody types
//  a duty: the column's Q_condenser is SPLIT in the ratio of the package's
//  own enthalpy steps along that curve,
//
//      Q_subcool / Q = [h_L(T_bub) - h_L(T_out)] / [h_V(T_dew) - h_L(T_out)]
//
//  so the zones sum to the column's duty exactly.  Each zone is then the
//  SAME design route (`ShellTubeHX::designPhaseChange`): a condensing film
//  for the first, a single-phase liquid film for the subcooler.
struct CondenserZone
{
    std::string                     name;
    std::string                     to;
    std::string                     utility;
    DictPtr                         rules;      // utility, pressureDesign, design {}
    scalar                          Q_kW = 0.0; // signed, as the column's
    ShellTubeHX::PhaseChangeProcess proc;
};

std::vector<CondenserZone> condenserZones(const std::string& unitName,
    const SimulationResult& result, const std::map<std::string, scalar>& k,
    const DictPtr& cond)
{
    const std::string who = "column '" + unitName + "' condenser zones";
    for (const char* key : { "utility", "design", "U", "LMTD", "pressureDesign" })
        if (cond->found(key))
            throw std::runtime_error(who + ": `" + key + "` is declared beside"
                " `zones ( ... )` -- with zones each zone carries its own"
                " `utility`, `pressureDesign` and `design {}`; delete the key"
                " at the `condenser {}` level.");
    const auto list = cond->lookupDictList("zones");
    if (list.empty() || list.size() > 2)
        throw std::runtime_error(who + ": `zones ( ... )` lists "
            + std::to_string(list.size()) + " zone(s); the condensing curve"
              " has two -- condensation to the saturated liquid and"
              " subcooling to the outlet -- so one or two are accepted.");
    std::vector<CondenserZone> zs;
    for (const DictPtr& zd : list)
    {
        const std::string miss = missingKeys(zd,
            { "name", "to", "utility", "pressureDesign", "design" });
        if (!miss.empty())
            throw std::runtime_error(who + ": a zone declares no " + miss
                + ".  Each is `{ name <word>; to saturatedLiquid|outlet;"
                  " utility <name>; pressureDesign <P>; design { ... } }`.");
        CondenserZone z;
        z.name = zd->lookupWord("name");
        z.to = zd->lookupWord("to");
        z.utility = zd->lookupWord("utility");
        z.rules = zd;
        if (z.to != "saturatedLiquid" && z.to != "outlet")
            throw std::runtime_error(who + ": " + registryRefusal::message(
                "zone end (`to`)", z.to, {"saturatedLiquid", "outlet"},
                "Accepted"));
        for (const auto& o : zs)
            if (o.name == z.name)
                throw std::runtime_error(who + ": two zones are named '"
                    + z.name + "'.");
        zs.push_back(std::move(z));
    }
    if (zs.back().to != "outlet"
        || (zs.size() == 2 && zs.front().to != "saturatedLiquid"))
        throw std::runtime_error(who + ": the zones follow the condensing"
            " curve in order -- with two, the first ends `to saturatedLiquid;`"
            " and the last `to outlet;`; one alone ends `to outlet;`.");

    auto qIt = k.find("Q_condenser_kW");
    if (qIt == k.end())
        throw std::runtime_error(who + ": the column publishes no"
            " 'Q_condenser_kW' KPI, so there is no duty to split.");
    const scalar Q = qIt->second;

    //  the whole curve, as the plain block reads it
    ShellTubeHX::PhaseChangeProcess whole =
        columnProcessSide(unitName, "condenser", result, k);
    scalar Tout = whole.T_out;
    std::string outletIs = "the distillate's temperature";
    sVector z = whole.z;
    std::string zIs = "the distillate's";
    if (!result.thermoForPost)
        throw std::runtime_error(who + ": this run carries no thermophysical"
            " package for its post-processing passes (only choupoSolve"
            " attaches one).");
    const std::shared_ptr<const ThermoPackage> pkg = result.thermoForPost();
    if (!pkg)
        throw std::runtime_error(who + ": the case's package could not be"
            " built for post-processing.");
    const ThermoPackage& tp = *pkg;
    //  A DECANTER: the overhead vapour is NOT the drawn layer.  The parts
    //  (C589) hold the condenser's outlet (`condensate`, at the decanter
    //  temperature) and the overhead vapour's composition: ONE home, read here
    //  and never re-derived from KPIs.
    const auto cpIt = result.columnParts.find(unitName);
    const ColumnPart* condPart = cpIt != result.columnParts.end()
        ? cpIt->second.byKind("condenser") : nullptr;
    if (condPart && condPart->variant == "decanter")
    {
        const auto& cps = cpIt->second.streams;
        const auto ov = cps.find("overhead"), co = cps.find("condensate");
        if (ov == cps.end() || co == cps.end())
            throw std::runtime_error(who + ": the column's parts publish no"
                " `overhead` / `condensate` stream, so the decanter's outlet"
                " temperature and the overhead vapour's composition are unknown.");
        Tout = co->second.T;
        outletIs = "the decanter temperature (the parts' `condensate`)";
        scalar sum = 0.0;
        for (std::size_t i = 0; i < tp.n() && i < ov->second.z.size(); ++i)
        {
            z[i] = ov->second.z[i];
            sum += z[i];
        }
        if (!(sum > 0.0))
            throw std::runtime_error(who + ": the overhead composition the"
                " column published sums to zero.");
        for (auto& zi : z) zi /= sum;
        zIs = "the column's overhead vapour (the parts' `overhead`)";
    }
    whole.T_out = Tout;
    whole.z = z;
    const scalar Tdew = whole.T_in, P = whole.P;

    if (zs.size() == 1)
    {
        zs[0].Q_kW = Q;
        zs[0].proc = whole;
        char b[400];
        std::snprintf(b, sizeof(b), "ONE zone, the whole duty: T_in the"
            " column's T_top (%.2f K), T_out %s (%.2f K), composition %s",
            static_cast<double>(Tdew), outletIs.c_str(),
            static_cast<double>(Tout), zIs.c_str());
        zs[0].proc.source = b;
        return zs;
    }

    scalar Tbub = 0.0;
    try { Tbub = bubbleT(tp, z, P, Tdew); }
    catch (const std::exception& e)
    {
        rethrowHardRefusal();
        throw std::runtime_error(who + ": the overhead's bubble point at "
            + std::to_string(P) + " Pa could not be found: " + e.what());
    }
    std::string bubNote;
    if (!std::isfinite(Tbub))
        throw std::runtime_error(who + ": the overhead's bubble point is not"
            " a number.");
    if (Tbub > Tdew)
    {
        //  the package's one-liquid bubble point above the column's top-tray
        //  temperature: the overhead condenses at one temperature (an
        //  azeotrope, or a top tray solved on another liquid model)
        bubNote = " (the package's bubble point, "
                + std::to_string(Tbub) + " K, is ABOVE T_top: the zone is"
                  " taken to condense at T_top)";
        Tbub = Tdew;
    }
    if (!(Tbub > Tout + 0.01))
        throw std::runtime_error(who + ": the outlet (" + std::to_string(Tout)
            + " K, " + outletIs + ") is not below the overhead's bubble point ("
            + std::to_string(Tbub) + " K): there is no subcooling zone to"
              " design.  Declare ONE zone `to outlet;`, or the plain"
              " `condenser { utility ...; design { ... } }` block.");
    const scalar hV  = tp.H_stream_formation(Tdew, P, 1.0, z);   // J/mol
    const scalar hLb = tp.H_stream_formation(Tbub, P, 0.0, z);
    const scalar hLo = tp.H_stream_formation(Tout, P, 0.0, z);
    if (!std::isfinite(hV) || !std::isfinite(hLb) || !std::isfinite(hLo)
        || !(hV > hLb) || !(hLb > hLo))
        throw std::runtime_error(who + ": the package's enthalpies along the"
            " condensing curve are not ordered (vapour at the dew point >"
            " liquid at the bubble point > liquid at the outlet), so the duty"
            " cannot be split.");
    const scalar fSub = (hLb - hLo) / (hV - hLo);
    scalar M = 0.0;                                             // kg/mol
    for (std::size_t i = 0; i < tp.n(); ++i) M += z[i] * tp.comp(i).MW() / 1000.0;
    const scalar Qsub = fSub * Q;                               // kW, signed
    const scalar mdot = std::abs(Q) * 1000.0 / ((hV - hLo) / M); // kg/s
    std::string flowNote;
    auto cIt = k.find("decanterCondensate_kmol_h");
    if (cIt != k.end())
    {
        char fb[160];
        std::snprintf(fb, sizeof(fb), " (the column's own condensate,"
            " decanterCondensate_kmol_h, is %.4g kg/s)",
            static_cast<double>(cIt->second / 3600.0 * 1000.0 * M));
        flowNote = fb;
    }

    char b[900];
    zs[0].Q_kW = Q - Qsub;
    zs[0].proc = whole;
    zs[0].proc.T_out = Tbub;
    std::snprintf(b, sizeof(b), "zone '%s' of %zu: the overhead condenses"
        " from the column's T_top (%.2f K, its dew point) to its bubble point"
        " at the column pressure (%.2f K)%s; composition %s; its duty %.6g kW"
        " is the column's Q_condenser (%.6g kW) less the subcooling zone's",
        zs[0].name.c_str(), zs.size(), static_cast<double>(Tdew),
        static_cast<double>(Tbub), bubNote.c_str(), zIs.c_str(),
        static_cast<double>(zs[0].Q_kW), static_cast<double>(Q));
    zs[0].proc.source = b;

    zs[1].Q_kW = Qsub;
    zs[1].proc = whole;
    zs[1].proc.sensible = true;
    zs[1].proc.label = "the condensate";
    zs[1].proc.T_in = Tbub;
    zs[1].proc.T_out = Tout;
    zs[1].proc.mdot = mdot;
    std::snprintf(b, sizeof(b), "zone '%s' of %zu: the condensate is cooled"
        " from its bubble point (%.2f K) to %s (%.2f K); its duty %.6g kW is"
        " the fraction %.5f = [h_L(T_bub) - h_L(T_out)] / [h_V(T_dew) -"
        " h_L(T_out)] of the column's Q_condenser (%.6g kW), on the case's"
        " package at the overhead's composition; flow |Q| / [h_V(T_dew) -"
        " h_L(T_out)] = %.4g kg/s%s",
        zs[1].name.c_str(), zs.size(), static_cast<double>(Tbub),
        outletIs.c_str(), static_cast<double>(Tout),
        static_cast<double>(Qsub), static_cast<double>(fSub),
        static_cast<double>(Q), static_cast<double>(mdot), flowNote.c_str());
    zs[1].proc.source = b;
    return zs;
}

} // namespace


//  WHAT EACH ZONE BUYS (C539): one allocation row per zone, on the utility
//  the zone DECLARES, held to the zone's own terminal temperatures.  A
//  utility whose temperatures cross the zone's is REFUSED by name -- the row
//  stays unallocated and says why -- never priced.
std::vector<UtilityAllocation> ColumnSize::condenserZoneServices(
    const std::string& unitName, const SimulationResult& result,
    const DictPtr& designRules)
{
    std::vector<UtilityAllocation> rows;
    if (!designRules || !designRules->found("condenser")) return rows;
    const DictPtr cond = designRules->subDict("condenser");
    if (!cond->hasDictList("zones")) return rows;
    auto kIt = result.kpis.find(unitName);
    if (kIt == result.kpis.end()) return rows;
    for (const auto& z : condenserZones(unitName, result, kIt->second, cond))
    {
        UtilityAllocation r;
        r.unit = unitName;
        r.port = "condenser";
        r.zone = z.name;
        r.tier = "cooling";
        r.duty_kW = z.Q_kW;
        r.T = z.proc.T_in;
        const Utility& u = UtilityCatalogue::byName(z.utility);
        const scalar dT1 = z.proc.T_in - u.T_out, dT2 = z.proc.T_out - u.T_in;
        char b[400];
        if (u.tier != "cooling" || !(u.dutyPerKg > 0.0))
            r.utility = "(refused: " + z.utility + " is not a cooling utility"
                        " with a dutyPerKg)";
        else if (dT1 <= 0.0 || dT2 <= 0.0)
        {
            std::snprintf(b, sizeof(b), "(refused: %s %.2f -> %.2f K crosses"
                " zone '%s' %.2f -> %.2f K)", z.utility.c_str(),
                static_cast<double>(u.T_in), static_cast<double>(u.T_out),
                z.name.c_str(), static_cast<double>(z.proc.T_in),
                static_cast<double>(z.proc.T_out));
            r.utility = b;
        }
        else
        {
            const scalar Qw = std::abs(z.Q_kW) * 1000.0;
            r.allocated = true;
            r.utility = u.name;
            r.kg_s = Qw / u.dutyPerKg;
            r.MW = Qw / 1.0e6;
            r.eur_h = (Qw * 3600.0 / 1.0e9) * u.cost;
        }
        rows.push_back(std::move(r));
    }
    return rows;
}


void ColumnSize::billTheDesignedUtility(
    std::vector<UtilityAllocation>& rows, const std::string& unitName,
    const std::vector<EquipmentSizing>& items, const DictPtr& designRules)
{
    if (!designRules) return;
    for (const std::string port : { "reboiler", "condenser" })
    {
        if (!designRules->found(port)) continue;
        const DictPtr block = designRules->subDict(port);
        if (block->hasDictList("zones") || !block->found("utility")) continue;
        //  Only an exchanger that WAS sized speaks for its utility: one whose
        //  temperatures cross has been refused, and the row stays as it was.
        bool sized = false;
        for (const auto& it : items) if (it.equipmentTag == port) sized = true;
        if (!sized) continue;
        const std::string designed = block->lookupWord("utility");
        const Utility& u = UtilityCatalogue::byName(designed);
        for (auto& r : rows)
        {
            if (r.unit != unitName || r.port != port || r.carried || r.utility == u.name)
                continue;
            const std::string who = "column '" + unitName + "' " + port;
            if (r.declared)
                throw std::runtime_error(who + ": the flowsheet declares utility '"
                    + r.utility + "' (`operation { " + port + " { utility ...; } }`) and"
                    " its sizing `designRules { " + port + " { utility ...; } }` declares"
                    " '" + u.name + "'.  One exchanger buys one utility: give the two the"
                    " same name, or delete the flowsheet's.");
            const scalar Q_kW = r.duty_kW;
            const scalar Qw = std::abs(Q_kW) * 1000.0;
            char b[300];
            std::snprintf(b, sizeof(b), "%s: billed on '%s' (%.4g EUR/h), the utility its"
                " exchanger is designed on; the pick by temperature was '%s' (%.4g EUR/h).",
                who.c_str(), u.name.c_str(),
                static_cast<double>(Qw * 3600.0 / 1.0e9 * u.cost), r.utility.c_str(),
                static_cast<double>(r.eur_h));
            r.allocated = true;
            r.utility   = u.name;
            r.kg_s      = Qw / u.dutyPerKg;
            r.MW        = Qw / 1.0e6;
            r.eur_h     = (Qw * 3600.0 / 1.0e9) * u.cost;
            std::cout << "        " << b << "\n";
        }
    }
}


std::vector<EquipmentSizing> ColumnSize::size(const std::string& unitName,
    const SimulationResult& result,
    const Material&         material,
    const DictPtr&          designRules) const
{
    auto kpiIt = result.kpis.find(unitName);
    if (kpiIt == result.kpis.end())
        throw std::runtime_error("ColumnSize: unit '" + unitName
            + "' has no KPIs in the simulation result");
    const auto& k = kpiIt->second;

    auto have = [&](const std::string& key) -> const scalar*
    {
        auto it = k.find(key);
        return it == k.end() ? nullptr : &it->second;
    };

    //  ---- THE SHELL: the one hard requirement -------------------------
    //
    //  A column with no diameter has no size at all, so this refusal is a
    //  THROW and costs the unit its whole sheet.  The remedy is one block in
    //  the case, and the message names it: the diameter is the tray
    //  hydraulics' answer, and a column that never ran the hydraulics has
    //  never been asked whether its trays can pass the traffic.
    const scalar* Dcol = have("diameter");
    if (!Dcol)
        throw std::runtime_error("ColumnSize: unit '" + unitName
            + "' publishes no 'diameter' KPI, so its shell cannot be sized.\n"
              "  The diameter of a tray column is the TRAY HYDRAULICS'"
              " answer, not a separate correlation:\n"
              "  add an `hydraulics { trayType sieve; traySpacing ...; ... }`"
              " block to the unit's `operation {}`\n"
              "  and leave `diameter` out of it to have the pass DESIGN the"
              " diameter (the widest tray sets it).\n"
              "  Declaring `diameter` there instead rates the trays against a"
              " tower you have chosen, and\n"
              "  that diameter is what this sizer would then use.");

    if (material.sigma_y <= 0.0)
        throw std::runtime_error("ColumnSize: material '" + material.name
            + "' has no sigma_y defined, so no wall thickness can be computed"
              " for column '" + unitName + "'");

    const scalar pressureDesign = designRules->lookupScalarIn("pressureDesign", Dims::pressure, "bar"); // bar

    //  C765 S1b: a column that declares a `pressureProfile` is under its HIGHEST pressure at the
    //  reboiler (stage N); the design pressure (gauge, as declared) below it is refused by name.
    //  Only the profile publishes `P_top_bar` beside `P_bottom_bar` (the packed paths publish
    //  the bottom alone), so the test reads nothing else.
    if (const scalar* Ptop = have("P_top_bar"))
        if (const scalar* Pbot = have("P_bottom_bar"))
        {
            const scalar PbotGauge = *Pbot - 1.01325;
            if (pressureDesign < PbotGauge)
                throw std::runtime_error("ColumnSize: unit '" + unitName + "' declares pressureDesign "
                    + std::to_string(pressureDesign) + " bar (gauge), BELOW the pressure of its reboiler:"
                    " the declared pressureProfile puts stage N at " + std::to_string(*Pbot)
                    + " bar absolute (" + std::to_string(PbotGauge) + " bar gauge; the top is "
                    + std::to_string(*Ptop) + " bar).  Raise `pressureDesign` above the bottom pressure.");
        }

    //  THE TRAY COUNT IS THE HYDRAULICS' OWN, NOT `nStages` ARITHMETIC.
    //  This sizer first computed `nStages - 2` -- "the condenser and the
    //  reboiler are stages, not trays" -- and it was WRONG BY ONE on the
    //  witness case: the solver's stage list carries the reboiler and NOT the
    //  condenser, so the hydraulics rated 14 trays where that rule said 13,
    //  and the tower came out half a tray spacing short.  `TrayHydraulics`
    //  decides what is a tray by asking whether the stage carries vapour
    //  traffic, which is the fact rather than a rule about the fact; it
    //  publishes the count and nothing re-derives it.
    const scalar* nTraysK = have("nTrays");
    if (!nTraysK)
        throw std::runtime_error("ColumnSize: unit '" + unitName
            + "' publishes no 'nTrays' KPI, so the tray stack has no height."
              "\n  It is written by the tray-hydraulics pass beside the"
              " diameter; a column with a `diameter` and no\n  `nTrays` is a"
              " state this engine should not be able to reach -- please report"
              " it.");

    //  THE TRAY SPACING HAS ONE HOME (C737 S4a, review S2-1): the tray hydraulics' `traySpacing`
    //  KPI -- the `hydraulics {}` value the flood capacity was computed with, or the assumed 0.50 m.
    //  The tower height is built from that same number, so the two cannot differ.  A `designRules
    //  { traySpacing }` is still ACCEPTED (older cases carry it) when it agrees; one that differs is
    //  refused by name, because it would show two spacings for one tower.
    const scalar* tsK = have("traySpacing");
    if (!tsK)
        throw std::runtime_error("ColumnSize: unit '" + unitName
            + "' publishes no 'traySpacing' KPI; it is written by the tray-hydraulics pass beside the"
              " diameter (its `hydraulics { traySpacing }`, assumed 0.50 m when absent).");
    const scalar traySpacing = *tsK;   // m
    if (traySpacing <= 0.0)
        throw std::runtime_error("ColumnSize: column '" + unitName
            + "' has a non-positive traySpacing");
    if (designRules->found("traySpacing"))
    {
        const scalar dr = designRules->lookupScalar("traySpacing");
        if (std::fabs(dr - traySpacing) > 1e-9 * std::max(1.0, traySpacing))
            throw std::runtime_error("ColumnSize: column '" + unitName
                + "': `designRules traySpacing " + std::to_string(dr) + " m` disagrees with the"
                  " `hydraulics { traySpacing " + std::to_string(traySpacing) + " m }` the flood"
                  " capacity was computed with.\n  The spacing has ONE home, the hydraulics block: it"
                  " sets both the flooding velocity and the tower height.  Delete the designRules"
                  " line or make it equal.");
    }

    const long nTrays = std::max(0L, std::lround(*nTraysK));

    std::vector<EquipmentSizing> items;

    EquipmentSizing shell;
    shell.unitName      = unitName;
    shell.equipmentType = "vessel";     // Turton prices a tower as a vertical vessel
    shell.equipmentTag  = "shell";
    shell.material      = material.name;

    const scalar disengage = designDefault::valueOr(
        designRules, designDefault::columnDisengagement,
        "distillationColumn", unitName, shell);
    const scalar sump = designDefault::valueOr(
        designRules, designDefault::columnSump,
        "distillationColumn", unitName, shell);
    const scalar corrosionAllow = designDefault::valueOr(
        designRules, designDefault::corrosionAllow,
        "distillationColumn", unitName, shell);
    const scalar jointEff = designDefault::valueOr(
        designRules, designDefault::jointEfficiency,
        "distillationColumn", unitName, shell);

    //  THE TANGENT-TO-TANGENT HEIGHT.  N trays leave N-1 gaps between them,
    //  plus the disengagement above and the sump below.
    const scalar H = (nTrays > 1 ? scalar(nTrays - 1) * traySpacing : 0.0)
                   + disengage + sump;
    const scalar D = *Dcol;
    const scalar V = 0.25 * constant::pi * D * D * H;         // m3

    const auto mech = vesselMechanics::wall(D, H, pressureDesign, material,
                                            jointEff, corrosionAllow);

    //  THE BASIS, STATED WHERE THE RULE IS APPLIED, and it names the swage
    //  decision because that is the one a reader will ask about.
    //
    //  IT BRANCHES ON WHICH MODE THE HYDRAULICS RAN IN, because otherwise one
    //  of the two sentences is FALSE.  With `diameter` omitted the pass
    //  DESIGNS it and the tower really is built straight at the wider
    //  section; with `diameter` declared the pass RATES the trays against a
    //  tower the author chose, which may be narrower than a section needs
    //  (`column10_flooding` declares 1.1 m and floods at 114 %).  Claiming
    //  "at the wider section" there would describe a tower nobody sized.
    const scalar* designedK = have("diameterDesigned");
    const bool designed = (designedK == nullptr) || (*designedK != 0.0);
    shell.basis = designed
        ? "straight tower at the wider section; D from the tray"
          " hydraulics, H = (nTrays-1)*traySpacing + disengagement + sump;"
          " t_wall ASME thin-wall"
        : "D DECLARED by the case and RATED by the tray hydraulics (not"
          " designed here -- compare D_rectifying and D_stripping, which are"
          " what each section would need); H = (nTrays-1)*traySpacing +"
          " disengagement + sump; t_wall ASME thin-wall";
    shell.set("D",              D,              "m");
    shell.set("H",              H,              "m");
    shell.set("V_R",            V,              "m3");
    shell.set("nTrays",         scalar(nTrays), "-");
    shell.set("traySpacing",    traySpacing,    "m");
    shell.set("t_wall",         mech.t_wall,    "m");
    shell.set("weight",         mech.weight,    "kg");
    shell.set("pressureDesign", pressureDesign, "bar");

    //  THE TWO SECTIONS, ON THE SHEET, WITH THE SWAGE TEST APPLIED.  The
    //  tower is built STRAIGHT (`D` above is the larger); these say what the
    //  swaged alternative would be and how far apart the two sections are, so
    //  a reader can make the economic comparison Choupo does not price.
    const scalar* Drect = have("diameter_rectifying");
    const scalar* Dstrip = have("diameter_stripping");
    if (Drect && Dstrip && *Drect > 0.0 && *Dstrip > 0.0)
    {
        const scalar big = std::max(*Drect, *Dstrip);
        const scalar sml = std::min(*Drect, *Dstrip);
        shell.set("D_rectifying", *Drect,             "m");
        shell.set("D_stripping",  *Dstrip,            "m");
        shell.set("swageGap",     (big - sml) / big,  "-");
    }

    //  THE RECORD'S PRESSURE RATING, from the one home both material limits
    //  live in (DEV.md 4c C86): the shell published a `pressureDesign` and
    //  compared it with nothing.  The temperature limit is `SizingPass`'s,
    //  once per item, like every other item's.
    materialLimits::pressure("vessel '" + shell.itemId() + "'", material,
                             pressureDesign);

    items.push_back(std::move(shell));

    //  ---- THE TRAY STACK ----------------------------------------------
    //  Sized, published, and costed by the tray: see the header.  A separate
    //  item rather than three more keys on the shell because it is a separate
    //  purchase, from a separate vendor, with a separate delivery -- and
    //  because burying an uncosted item inside a costed one is how a total
    //  comes to look complete when it is not.
    if (nTrays > 0)
    {
        EquipmentSizing trays;
        trays.unitName      = unitName;
        //  A valve tower is priced by Turton's valve row; a sieve one by the sieve row (C737 S4a).
        const bool valveStack = (have("trayTypeValve") != nullptr);
        trays.equipmentType = "sieveTrays";
        if (valveStack) trays.equipmentType = "valveTrays";
        trays.equipmentTag  = "trays";
        trays.material      = material.name;
        trays.basis =
            "nTrays as the hydraulics pass rated them (a stage carrying"
            " vapour traffic is a tray); tray area = pi D^2 / 4 at the tower"
            " diameter";
        trays.set("nTrays",      scalar(nTrays),                "-");
        trays.set("D",           D,                             "m");
        trays.set("A",           0.25 * constant::pi * D * D,   "m2");
        trays.set("traySpacing", traySpacing,                   "m");
        if (valveStack)
            if (const scalar* nv = have("valvesPerTray"))
                trays.set("valvesPerTray", *nv, "-");
        //  THE TRAYS' MATERIAL CLASS, carried to the costing model as the
        //  author declared it (2026-10-05, DEV.md 4c C38 item 1).  Read here
        //  only to pass it on: the class is Turton's F_BM vocabulary and the
        //  costing model is what refuses an absent or unknown word, by name,
        //  leaving the trays sized and the total INCOMPLETE.  `material`
        //  above stays the column's construction material; the class that
        //  PRICED the trays is the cost's own `material`.
        if (designRules->found("trayMaterial"))
            trays.costWords["trayMaterial"] = designRules->lookupWord("trayMaterial");
        items.push_back(std::move(trays));
    }

    //  ---- THE TWO EXCHANGERS ------------------------------------------
    //  Each is a `shellTubeHX` in every sense that matters to a sizer and to
    //  a costing model, so it goes through the SAME rule a heater does --
    //  `ShellTubeHX::sizeFromDuty` -- with the duty this column published and
    //  the U and LMTD the author declared.  Writing A = Q/(U*LMTD) again here
    //  would be a second home for the correlation AND for its five units.
    //  WHICH EXCHANGERS A COLUMN HAS, AND WHICH KPI IS EACH ONE'S DUTY, is the
    //  column's own statement (`ColumnParts`, C589): one home, no table here.
    const auto cpIt = result.columnParts.find(unitName);
    if (cpIt == result.columnParts.end())
        throw std::runtime_error("ColumnSize: unit '" + unitName
            + "' published no parts (`columnParts`), so it is not known which"
              " pieces of equipment this column has.");
    const ColumnParts& colParts = cpIt->second;
    struct Exchanger { std::string tag; std::string kpi; std::string block; };
    std::vector<Exchanger> exchangers;
    for (const auto& pt : colParts.parts)
        if ((pt.kind == "condenser" || pt.kind == "reboiler") && !pt.dutyKpi.empty())
            exchangers.push_back({ pt.tag, pt.dutyKpi, pt.kind });
        else if (pt.kind == "stageExchanger")          // C1016: said by name, never left out in silence
            itemNotBuilt(unitName, pt.tag, "the exchanger of a `stageHeat` entry (stage "
                + std::to_string(pt.stage) + ") is not sized yet: its duty is in the energy and utility"
                  " reports, its area and cost are not.");
    for (const auto& e : exchangers)
    {
        const scalar* Q = have(e.kpi);
        if (!Q)
        {
            itemNotBuilt(unitName, e.tag, std::string("the column publishes no '")
                + e.kpi + "' KPI, so there is no duty to size an area from.");
            continue;
        }
        if (!designRules->found(e.block))
        {
            itemNotBuilt(unitName, e.tag,
                "the case declares no `" + std::string(e.block) + " { U ...;"
                " LMTD ...; pressureDesign ...; }` block in this column's"
                " `designRules {}`.  U and the approach temperature do not"
                " follow from a converged column -- they are a choice about"
                " the SERVICE and its coolant, and they are yours.");
            continue;
        }
        auto sub = designRules->subDict(e.block);

        //  THE CONDENSER IN ZONES (C539): exchangers in series along the
        //  column's condensing curve, each the same design route on its own
        //  duty and utility.  See `condenserZones` above.
        if (sub->hasDictList("zones"))
        {
            if (std::string(e.tag) != "condenser")
            {
                itemNotBuilt(unitName, e.tag, "`zones ( ... )` is the"
                    " CONDENSER's grammar (condensation, then subcooling); a"
                    " reboiler is one pool at one temperature.");
                continue;
            }
            std::vector<CondenserZone> zs;
            try { zs = condenserZones(unitName, result, k, sub); }
            catch (const std::exception& ex)
            {
                itemNotBuilt(unitName, e.tag, ex.what());
                continue;
            }
            for (const auto& z : zs)
            {
                const std::string tag = "condenser-" + z.name;
                std::cout << "  [condenser zone] column '" << unitName << "' "
                          << z.proc.source << "\n";
                try
                {
                    items.push_back(ShellTubeHX::designPhaseChange(unitName,
                        z.Q_kW, z.proc, result, material, z.rules, tag));
                }
                catch (const std::exception& ex)
                {
                    itemNotBuilt(unitName, tag, ex.what());
                }
            }
            continue;
        }

        //  THE DETAILED DESIGN (C124): the SAME route 4 a flowsheet exchanger
        //  reaches, its process side read off this column and priced by a
        //  phase-change film.  U and LMTD are then RESULTS -- typed beside it
        //  they are refused, by the one sentence route 4 refuses them with.
        if (sub->found("design"))
        {
            const std::string missingD =
                missingKeys(sub, { "utility", "pressureDesign" });
            if (!missingD.empty())
            {
                itemNotBuilt(unitName, e.tag,
                    "its `" + std::string(e.block) + " {}` block carries a"
                    " `design {}` and declares no " + missingD + ".");
                continue;
            }
            try
            {
                const auto proc = columnProcessSide(unitName, e.tag, result, k);
                items.push_back(ShellTubeHX::designPhaseChange(unitName, *Q,
                    proc, result, material, sub, e.tag));
            }
            catch (const std::exception& ex)
            {
                itemNotBuilt(unitName, e.tag, ex.what());
            }
            continue;
        }

        const std::string missing = missingKeys(sub, { "U", "LMTD", "pressureDesign" });
        if (!missing.empty())
        {
            itemNotBuilt(unitName, e.tag,
                "its `" + std::string(e.block) + " {}` block declares no "
                + missing + ".");
            continue;
        }
        //  The tag goes IN, so the rule's own rating line names the item.
        EquipmentSizing hx =
            ShellTubeHX::sizeFromDuty(unitName, *Q, material, sub, e.tag);
        //  The duty's NAME matters as much as its value on a sheet with two
        //  exchangers: `Q_kW` alone cannot say which service this is.
        hx.basis = "A = Q/(U*LMTD) with U and LMTD author-set; Q is the"
                   " column's own " + std::string(e.kpi) + " KPI";
        items.push_back(std::move(hx));
    }

    //  ---- THE DECANTER (C574; the vessel itself is backlog C571) -------
    //  A column whose condenser is a decanter has no reflux drum: the
    //  condensate settles as two layers.  A settler is sized on the
    //  dispersed drops' settling velocity and each layer's residence time,
    //  which this sizer does not carry yet -- said by name, never sized as a
    //  drum (a single-liquid hold-up volume would be a wrong vessel).
    if (colParts.byKind("decanter"))
    {
        itemNotBuilt(unitName, "decanter vessel",
            "this column's condenser is a DECANTER (two liquid layers settled"
            " at its declared temperature), and a liquid-liquid settler is not"
            " sizeable yet (backlog C571: the dispersed phase's settling"
            " velocity and each layer's residence time)."
            + std::string(designRules->found("refluxDrum")
                ? "  The `refluxDrum {}` block was NOT read: a reflux drum's"
                  " single-liquid hold-up is not a settler."
                : "  The condenser above is the cooling duty only."));
        return items;
    }

    //  ---- THE REFLUX DRUM ----------------------------------------------
    if (colParts.byKind("refluxDrum") && designRules->found("refluxDrum"))
    {
        auto sub = designRules->subDict("refluxDrum");
        const std::string missing =
            missingKeys(sub, { "residenceTime", "pressureDesign" });
        const scalar* Qc = have("Q_condensate_m3_s");
        if (!missing.empty())
            itemNotBuilt(unitName, "reflux drum",
                "its `refluxDrum {}` block declares no " + missing + ".");
        else if (!Qc || *Qc <= 0.0)
            itemNotBuilt(unitName, "reflux drum",
                "the column publishes no 'Q_condensate_m3_s' KPI, so the"
                " volume the condensate occupies is unknown.  That KPI is"
                " written by the tray-hydraulics pass from the thermo"
                " package's LIQUID density; a package that cannot supply one"
                " cannot size a drum, and the ideal-gas volume every other"
                " vessel is sized on would be wrong here by about three"
                " orders of magnitude.");
        else
        {
            EquipmentSizing drum;
            drum.unitName      = unitName;
            drum.equipmentType = "vessel";
            drum.equipmentTag  = "refluxDrum";
            drum.material      = material.name;

            const scalar tau  = sub->lookupScalar("residenceTime");        // s
            const scalar pDes = sub->lookupScalarIn("pressureDesign", Dims::pressure, "bar");       // bar
            const scalar LoD  = designDefault::valueOr(
                sub, designDefault::vesselLoverD,
                "reflux drum of distillationColumn", unitName, drum);
            const scalar ca = designDefault::valueOr(
                sub, designDefault::corrosionAllow,
                "reflux drum of distillationColumn", unitName, drum);
            const scalar je = designDefault::valueOr(
                sub, designDefault::jointEfficiency,
                "reflux drum of distillationColumn", unitName, drum);

            const scalar Vd = *Qc * tau;                                   // m3
            const scalar Dd = std::cbrt(4.0 * Vd / (constant::pi * LoD));  // m
            const scalar Hd = LoD * Dd;                                    // m
            const auto md = vesselMechanics::wall(Dd, Hd, pDes, material, je, ca);

            drum.basis =
                "V = Q_condensate * residenceTime; Q_condensate is the"
                " overhead vapour condensed, priced at the LIQUID density of"
                " the top-tray temperature; D and H from L_over_D; t_wall"
                " ASME thin-wall";
            drum.set("V_R",            Vd,        "m3");
            drum.set("D",              Dd,        "m");
            drum.set("H",              Hd,        "m");
            drum.set("L_over_D",       LoD,       "-");
            drum.set("residenceTime",  tau,       "s");
            drum.set("Q_condensate",   *Qc,       "m3/s");
            drum.set("t_wall",         md.t_wall, "m");
            drum.set("weight",         md.weight, "kg");
            drum.set("pressureDesign", pDes,      "bar");
            materialLimits::pressure("vessel '" + drum.itemId() + "'",
                                     material, pDes);
            items.push_back(std::move(drum));
        }
    }
    else
        itemNotBuilt(unitName, "reflux drum",
            "the case declares no `refluxDrum { residenceTime ...;"
            " pressureDesign ...; }` block in this column's `designRules {}`."
            "  How long the condensate is held is an operability choice, not"
            " a consequence of the separation, and it is yours.");

    return items;
}

} // namespace Choupo

// ************************************************************************* //
