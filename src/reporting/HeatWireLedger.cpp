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
\*---------------------------------------------------------------------------*/

#include "HeatWireLedger.H"
#include "BalanceMath.H"
#include "result/EnergyItems.H"
#include "thermo/PureSaturation.H"

#include <map>
#include <limits>
#include <algorithm>
#include <cmath>
#include <fstream>
#include <iomanip>
#include <optional>
#include <sstream>

namespace Choupo {
namespace reporting {

namespace {

constexpr scalar kSoleRel  = 1.0e-3;   // the wire IS the unit's duty within this
constexpr scalar kPressRel = 0.05;     // a larger pressure change moves T by itself

std::string K(scalar v)
{
    std::ostringstream o;
    o << std::fixed << std::setprecision(2) << v;
    return o.str();
}

//  One end of a wire: what the unit's own streams say about the temperature
//  at which its heat is given or taken.
struct Side
{
    scalar Tin = HeatWireRow::none, Tout = HeatWireRow::none;
    bool   sole = false;                     // this wire is the unit's whole duty
    std::string why;                         // why the temperatures are not known
    const ProcessStream* in = nullptr;       // set when the side is one stream
    const ProcessStream* out = nullptr;      //   followed from end to end
};

Side readSide(const ReportContext& ctx, const SecondLawUnit& u,
              const std::string& port, scalar dutyKW)
{
    Side s;
    const auto k = ctx.result.kpis.find(u.name);
    const auto kpi = [&](const char* name) -> scalar
    {
        if (k == ctx.result.kpis.end()) return HeatWireRow::none;
        const auto it = k->second.find(name);
        return it == k->second.end() ? HeatWireRow::none : it->second;
    };

    //  A column's two heat ports, at the temperatures the column publishes.
    if (port == "condenser")
    {
        s.sole = true;
        s.Tin  = kpi("T_top");                       // the vapour of the top tray
        if (!u.outs.empty() && u.outs[0] && u.outs[0]->F > 0.0)
            s.Tout = u.outs[0]->T;                   // the distillate
        if (!(s.Tin >= s.Tout)) s.Tin = std::numeric_limits<scalar>::quiet_NaN();
        if (std::isnan(s.Tin) || std::isnan(s.Tout))
            s.why = "the column publishes no pair of condenser temperatures";
        return s;
    }
    if (port == "reboiler")
    {
        s.sole = true;
        s.Tout = kpi("T_bottom");
        s.why  = "the column does not publish the temperature of the liquid"
                 " that enters its reboiler";
        return s;
    }

    //  Sole: the unit's own heat items add up to what the wire carries.
    scalar Q = 0.0;
    if (k != ctx.result.kpis.end())
        for (const auto& [name, v] : k->second)
            if (isEnergyItemKpi(name, partsOf(ctx.result.columnParts, u.name))
                && !isWorkItemKpi(name)) Q += v;
    s.sole = std::abs(Q - dutyKW) <= kSoleRel * std::abs(dutyKW);
    if (Q * dutyKW < 0.0)
    {
        s.why = "SIGN";
        return s;
    }

    std::vector<const ProcessStream*> in, out;
    for (const ProcessStream* p : u.ins)
        if (p && p->F > 0.0 && p->category.empty()) in.push_back(p);
    for (const ProcessStream* p : u.outs)
        if (p && p->F > 0.0 && p->category.empty()) out.push_back(p);

    if (u.type == "cstr" && !out.empty())
    {
        s.Tin = s.Tout = out[0]->T;                  // well mixed: one temperature
        return s;
    }
    const bool follows = u.type == "heater" || u.type == "phaseChanger"
                      || u.type == "boiler" || u.type == "condenser";
    if (!follows || in.size() != 1 || out.size() != 1)
    {
        s.why = "unit '" + u.name + "' (" + u.type + ") does not publish the"
                " temperatures at which it exchanges heat";
        return s;
    }
    if (std::abs(out[0]->P - in[0]->P) > kPressRel * in[0]->P)
    {
        s.why = "the pressure of unit '" + u.name + "' changes by more than 5 %:"
                " its temperature does not follow the heat alone";
        return s;
    }
    s.in = in[0];        s.out = out[0];
    s.Tin = in[0]->T;    s.Tout = out[0]->T;
    return s;
}

//  Temperature against enthalpy of a stream that is a pure fluid or keeps one
//  phase.  No flash: the saturation temperature is the one home's.
class Curve
{
public:
    static std::optional<Curve> make(const ProcessStream& in, const ProcessStream& out,
                                     const ThermoPackage& th, std::string& why)
    {
        Curve c;
        c.th_ = &th;  c.z_ = in.z;  c.P_ = out.P;
        c.Hin_  = streamH_elements(in, th)  / in.F;
        c.Hout_ = streamH_elements(out, th) / out.F;
        c.Tin_ = in.T;  c.Tout_ = out.T;
        const bool onePhase = in.vf == out.vf && (in.vf == 0.0 || in.vf == 1.0);
        int pure = -1;
        for (std::size_t i = 0; i < in.z.size(); ++i)
            if (in.z[i] > 1.0 - 1.0e-9) pure = static_cast<int>(i);
        if (pure >= 0)
        {
            const auto sat = pureSaturationTemperature(th, pure, out.P);
            if (sat.value) c.Tsat_ = *sat.value;
        }
        c.vf_ = in.vf;
        if (c.Tsat_ <= 0.0 && !onePhase)
        {
            why = "stream '" + in.name + "' is a mixture that changes phase";
            return std::nullopt;
        }
        //  The curve must pass through the two published ends.
        const scalar span = std::abs(c.Hout_ - c.Hin_);
        for (const auto& [T, H] : {std::pair{c.Tin_, c.Hin_}, std::pair{c.Tout_, c.Hout_}})
            if (!(c.Tsat_ > 0.0 && std::abs(T - c.Tsat_) < 1.0e-3)
                && std::abs(c.h(T) - H) > 0.01 * span)
            {
                why = "the enthalpy curve of stream '" + in.name
                    + "' misses one of its ends";
                return std::nullopt;
            }
        return c;
    }
    //  T where the fraction x of the enthalpy change, from the inlet, is done.
    scalar T(scalar x) const
    {
        if (x <= 0.0) return Tin_;
        if (x >= 1.0) return Tout_;
        const scalar H = Hin_ + x * (Hout_ - Hin_);
        scalar lo = std::min(Tin_, Tout_), hi = std::max(Tin_, Tout_);
        for (int k = 0; k < 50 && hi - lo > 1.0e-6; ++k)
        {
            const scalar m = 0.5 * (lo + hi);
            (h(m) < H ? lo : hi) = m;
        }
        return 0.5 * (lo + hi);
    }

private:
    scalar h(scalar T) const
    {
        const scalar vf = Tsat_ > 0.0 ? (T < Tsat_ ? 0.0 : 1.0) : vf_;
        return th_->H_stream_formation(T, P_, vf, z_);
    }
    const ThermoPackage* th_ = nullptr;
    sVector z_;
    scalar P_ = 0.0, vf_ = 0.0, Tsat_ = 0.0;
    scalar Tin_ = 0.0, Tout_ = 0.0, Hin_ = 0.0, Hout_ = 0.0;
};

//  The smallest counter-current difference along the duty: a grid, refined
//  twice about its minimum (the corner where boiling starts lies between nodes).
struct Inside { scalar dT = 1.0e30, x = 0.0, Th = 0.0, Tc = 0.0; };

Inside smallestInside(const Curve& hot, const Curve& cold)
{
    Inside best;
    scalar a = 0.0, b = 1.0;
    for (int pass = 0; pass < 3; ++pass)
    {
        const int n = 40;
        const scalar w = (b - a) / n;
        for (int k = 0; k <= n; ++k)
        {
            const scalar x = a + w * k;                // from the hot end
            const scalar Th = hot.T(x), Tc = cold.T(1.0 - x);
            if (Th - Tc < best.dT) best = {Th - Tc, x, Th, Tc};
        }
        a = std::max(0.0, best.x - w);
        b = std::min(1.0, best.x + w);
    }
    return best;
}

} // namespace

std::vector<HeatWireRow> judgeHeatWires(const ReportContext& ctx,
                                        const std::vector<SecondLawUnit>& units,
                                        const std::map<std::string, scalar>& dS)
{
    std::vector<HeatWireRow> rows;
    const auto find = [&](const std::string& n) -> const SecondLawUnit*
    {
        for (const auto& u : units) if (u.name == n) return &u;
        return nullptr;
    };
    const scalar tol = kHeatWireTolK;

    for (const EnergyWire& w : ctx.result.energyWires)
    {
        if (w.kind != "heat") continue;
        HeatWireRow r;
        r.label = w.fromUnit + "." + w.fromPort + "->" + w.toUnit;
        r.declared = !w.arrangement.empty();
        r.arrangement = r.declared ? w.arrangement : "counterCurrent";
        const auto done = [&](const char* outcome, const std::string& reason,
                              const std::string& detail)
        {
            r.outcome = outcome;  r.reason = reason;  r.detail = detail;
            rows.push_back(r);
        };
        //  The value is the heat the wire's TARGET receives: negative means
        //  the target is cooled and the publishing unit takes the heat.
        const bool forward = w.value >= 0.0;
        r.Q = std::abs(w.value) / 1000.0;
        r.giver = forward ? w.fromUnit : w.toUnit;
        r.taker = forward ? w.toUnit : w.fromUnit;
        if (r.Q <= 0.0)
        {
            done("HOLDS", "", "the wire carries no heat");
            continue;
        }
        const SecondLawUnit* gu = find(r.giver);
        const SecondLawUnit* tu = find(r.taker);
        if (!gu || !tu)
        {
            done("NOT_JUDGED", "UNIT_NOT_IN_LEDGER", "one end of the wire has no row in the energy balance");
            continue;
        }
        //  An intrinsic port exists on a column only.
        const auto portOf = [&](bool publisher, const SecondLawUnit& u) -> std::string
        {
            const bool column = u.type.find("olumn") != std::string::npos;
            return publisher && column && (w.fromPort == "condenser" || w.fromPort == "reboiler")
                 ? w.fromPort : std::string();
        };
        Side hot  = readSide(ctx, *gu, portOf(forward, *gu), -r.Q);
        Side cold = readSide(ctx, *tu, portOf(!forward, *tu), r.Q);
        int samePort = 0;
        for (const EnergyWire& o : ctx.result.energyWires)
            if (o.kind == "heat" && o.fromUnit == w.fromUnit && o.fromPort == w.fromPort) ++samePort;
        if (samePort > 1) (forward ? hot : cold).sole = false;

        if (hot.why == "SIGN" || cold.why == "SIGN")
        {
            done("NOT_JUDGED", "DUTY_SIGN_DISAGREES",
                 "the wire says '" + r.giver + "' gives heat to '" + r.taker
                 + "' but a unit's own duty has the other sign: check the sign of"
                   " the wire's expression");
            continue;
        }
        r.hotIn = hot.Tin;    r.hotOut = hot.Tout;
        r.coldIn = cold.Tin;  r.coldOut = cold.Tout;

        //  A side that moves against its heat says nothing about where.
        if (hot.Tout > hot.Tin + tol || cold.Tin > cold.Tout + tol)
        {
            done("NOT_JUDGED", "TEMPERATURE_AGAINST_THE_HEAT",
                 "a unit that gives heat leaves hotter; or one that takes it leaves colder");
            continue;
        }

        //  The entropy of the pair: printed, never judged.
        const auto entropyOf = [&](const Side& s, const std::string& n, scalar Q) -> scalar
        {
            if (s.in && s.sole && dS.count(n)) return dS.at(n);
            return std::isnan(s.Tout) ? HeatWireRow::none : Q / s.Tout;
        };
        r.Sgen = entropyOf(hot, r.giver, -r.Q) + entropyOf(cold, r.taker, r.Q);
        if (!std::isnan(r.Sgen))
            r.SgenBasis = hot.in && hot.sole && cold.in && cold.sole
                ? "entropy change of the two units' streams"
                : "a side that is not one stream counts Q/T at its outlet temperature";

        //  NaN compares false everywhere below: an unknown end is never a pass
        //  and never a violation.
        struct End { const char* name; scalar d; bool binds; const char* a; const char* b; scalar Ta, Tb; };
        const bool co = r.arrangement == "coCurrent";
        std::vector<End> ends;
        ends.push_back({"hot inlet against cold inlet", hot.Tin - cold.Tin, true,
                        "enters at", "enters at", hot.Tin, cold.Tin});
        if (co)
            ends.push_back({"hot outlet against cold outlet", hot.Tout - cold.Tout,
                            hot.sole && cold.sole, "leaves at", "leaves at", hot.Tout, cold.Tout});
        else
        {
            ends.push_back({"hot inlet against cold outlet", hot.Tin - cold.Tout, cold.sole,
                            "enters at", "leaves at", hot.Tin, cold.Tout});
            ends.push_back({"hot outlet against cold inlet", hot.Tout - cold.Tin, hot.sole,
                            "leaves at", "enters at", hot.Tout, cold.Tin});
        }
        const End* worst = nullptr;
        bool allKnown = hot.sole && cold.sole;
        for (const End& e : ends)
        {
            if (!e.binds) continue;
            if (std::isnan(e.d)) { allKnown = false; continue; }
            if (!worst || e.d < worst->d) worst = &e;
        }
        if (worst) r.approach = worst->d;
        if (worst && worst->d < -tol)
        {
            std::string s = "the giver '" + r.giver + "' " + worst->a + " " + K(worst->Ta)
                + " K and the taker '" + r.taker + "' " + worst->b + " " + K(worst->Tb)
                + " K: heat would flow from cold to hot";
            s += co ? " (co-current; declared)" : " in any arrangement";
            done("VIOLATES", "HEAT_WIRE_CROSSED", s);
            continue;
        }
        //  Coldest point of the giver above the hottest point of the taker:
        //  no arrangement, no sharing and no plateau can cross.
        if (hot.Tout >= cold.Tout - tol)
        {
            r.inside = "no point of the giver is colder than any point of the taker";
            done("HOLDS", "", r.inside);
            continue;
        }
        if (!allKnown)
        {
            if (!hot.why.empty() || !cold.why.empty())
                done("NOT_JUDGED", "NO_END_TEMPERATURES", hot.why.empty() ? cold.why : hot.why);
            else
                done("NOT_JUDGED", "SHARED_DUTY",
                     "the wire is not the whole duty of '" + (hot.sole ? r.taker : r.giver)
                     + "': where on that unit it acts is not declared");
            continue;
        }

        //  Counter-current holds at its ends and co-current does not.
        std::string why;
        if (hot.in && cold.in)
            try
            {
                const auto hc = Curve::make(*hot.in, *hot.out, ctx.thermo, why);
                const auto cc = hc ? Curve::make(*cold.in, *cold.out, ctx.thermo, why)
                                   : std::nullopt;
                if (hc && cc)
                {
                    const Inside in = smallestInside(*hc, *cc);
                    r.approach = std::min(r.approach, in.dT);
                    r.inside = "smallest difference " + K(in.dT) + " K (" + K(in.Th) + " K against "
                             + K(in.Tc) + " K) after " + K(100.0 * in.x) + " % of the duty from the hot end";
                    if (in.dT < -tol)
                    {
                        done("VIOLATES", "HEAT_WIRE_CROSSED_INSIDE",
                             "the ends hold but the temperatures cross between them: " + r.inside);
                        continue;
                    }
                }
            }
            catch (const std::exception& ex) { why = ex.what(); }
        else why = "a side is not one stream followed from end to end";
        if (r.inside.empty()) r.inside = "between the ends NOT checked: " + why;
        std::string note = r.inside;
        if (!r.declared)
            note += "; arrangement not declared: possible counter-current only (co-current would cross by "
                  + K(cold.Tout - hot.Tout) + " K)";
        done("HOLDS", "", note);
    }
    return rows;
}

void writeHeatWires(const std::filesystem::path& file,
                    const std::vector<HeatWireRow>& rows)
{
    if (rows.empty())
    {
        std::error_code ec;
        std::filesystem::remove(file, ec);       // an earlier run's wires
        return;
    }
    const auto num = [](scalar v)
    {
        std::ostringstream o;
        if (!std::isnan(v)) o << std::fixed << std::setprecision(4) << v;
        return o.str();
    };
    const auto text = [](std::string s)
    {
        for (char& c : s) if (c == ',' || c == '\n' || c == '"') c = ';';
        return s;
    };
    std::ofstream f(file);
    f << "wire,giver,taker,Q_kW,arrangement,declared,T_giver_in_K,T_giver_out_K,"
         "T_taker_in_K,T_taker_out_K,smallest_difference_K,tolerance_K,outcome,"
         "reason,detail,S_gen_pair_W_per_K,S_gen_basis\n";
    for (const HeatWireRow& r : rows)
        f << r.label << "," << r.giver << "," << r.taker << "," << num(r.Q) << ","
          << r.arrangement << "," << (r.declared ? "yes" : "no") << ","
          << num(r.hotIn) << "," << num(r.hotOut) << "," << num(r.coldIn) << ","
          << num(r.coldOut) << "," << num(r.approach) << "," << kHeatWireTolK << ","
          << r.outcome << "," << r.reason << "," << text(r.detail) << ","
          << num(1.0e3 * r.Sgen) << "," << r.SgenBasis << "\n";
}

} // namespace reporting
} // namespace Choupo
