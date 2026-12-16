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

/*---------------------------------------------------------------------------*\
  Choupo -- the parts of a distillation column (C589 slice 2): see the header.
  License: GPL-3.0-or-later
\*---------------------------------------------------------------------------*/
#include "result/ColumnParts.H"

#include <algorithm>
#include <memory>

namespace Choupo
{

ColumnParts ColumnParts::graph(const std::string& variant, bool noProducts)
{
    ColumnParts g;
    const bool decanter = (variant == "decanter");
    {
        ColumnPart shell;
        shell.kind = "shell";  shell.tag = "shell";
        shell.in   = { "reflux", "boilup" };
        shell.out  = { "overhead", "sumpLiquid" };
        g.parts.push_back(shell);
    }
    {
        ColumnPart c;
        c.kind = "condenser";  c.tag = "condenser";  c.variant = variant;
        c.dutyKpi = "Q_condenser_kW";
        c.in  = { "overhead" };
        c.out = { "condensate" };
        g.parts.push_back(c);
    }
    {
        ColumnPart d;
        d.kind = decanter ? "decanter" : "refluxDrum";
        d.tag  = decanter ? "decanter" : "refluxDrum";
        d.in   = { "condensate" };
        d.out  = noProducts ? std::vector<std::string>{ "reflux" }
                            : std::vector<std::string>{ "reflux", "product:distillate" };
        g.parts.push_back(d);
    }
    {
        ColumnPart r;
        r.kind = "reboiler";  r.tag = "reboiler";
        r.dutyKpi = "Q_reboiler_kW";
        r.in  = { "sumpLiquid" };
        r.out = noProducts ? std::vector<std::string>{ "boilup" }
                           : std::vector<std::string>{ "boilup", "product:bottoms" };
        g.parts.push_back(r);
    }
    return g;
}

const ColumnPart* ColumnParts::byKind(const std::string& kind) const
{
    for (const auto& p : parts) if (p.kind == kind) return &p;
    return nullptr;
}

const ColumnPart* ColumnParts::byTag(const std::string& tag) const
{
    for (const auto& p : parts) if (p.tag == tag) return &p;
    return nullptr;
}

const ColumnPart* ColumnParts::ownerOfProduct(const std::string& role) const
{
    const std::string key = "product:" + role;
    for (const auto& p : parts)
        if (std::find(p.out.begin(), p.out.end(), key) != p.out.end()) return &p;
    return nullptr;
}

std::vector<std::string> ColumnParts::portChain(const std::string& role) const
{
    std::vector<std::string> chain;
    const ColumnPart* at = ownerOfProduct(role);
    while (at && std::find(chain.begin(), chain.end(), at->tag) == chain.end())
    {
        chain.push_back(at->tag);
        const ColumnPart* up = nullptr;
        for (const auto& in : at->in)
            for (const auto& p : parts)
                if (&p != at && std::find(p.out.begin(), p.out.end(), in) != p.out.end())
                { up = &p; break; }
        at = up;
    }
    return chain;
}

void publishColumnBottom(ColumnParts& parts, const ColumnBottomStates& b)
{
    auto put = [&](const char* name, scalar F, scalar T, scalar P, scalar vf, const sVector& z)
    {
        ProcessStream s;
        s.name = name;  s.F = F;  s.T = T;  s.P = P;  s.vf = vf;  s.z = z;
        parts.streams[s.name] = std::move(s);
    };
    put("sumpLiquid", b.Lsump, b.Tsump, b.Psump, 0.0, b.xsump);
    put("boilup",     b.Vb,    b.Tb,    b.Pboil, 1.0, b.yb);
    parts.reboilerEnvelope_kW = b.Q_env_kW;
}

void publishColumnTop(ColumnParts& parts, const ColumnTopStates& t)
{
    auto make = [&](const char* name, scalar F, scalar T, scalar vf,
                    const sVector& z)
    {
        ProcessStream s;
        s.name = name;  s.F = F;  s.T = T;  s.P = t.P;  s.vf = vf;  s.z = z;
        return s;
    };
    auto put = [&](ProcessStream s) { parts.streams[s.name] = std::move(s); };

    if (t.variant == "partial")
    {
        //  stage 1 is the condenser: the vapour rises from stage 2, a
        //  two-phase mixture leaves at the condenser's own T_1, and the
        //  liquid part is the reflux.
        const scalar F = t.D + t.L1;
        sVector zc(t.xD.size(), 0.0);
        for (std::size_t i = 0; i < zc.size(); ++i)
            zc[i] = F > 0.0 ? (t.D * t.xD[i] + t.L1 * t.x1[i]) / F : 0.0;
        put(make("overhead",   t.Vin, t.T2, 1.0, t.y2));
        put(make("condensate", F, t.T1, F > 0.0 ? t.D / F : 1.0, zc));
        put(make("reflux",     t.L1, t.T1, 0.0, t.x1));
        return;
    }
    put(make("overhead", t.Vtop, t.T1, 1.0, t.xD));
    if (t.variant == "decanter")
    {
        ProcessStream c = make("condensate", t.decC, t.Tdec, 0.0, t.xD);
        if (t.split && !t.xOrg.empty())
        {
            auto org = std::make_shared<sVector>(t.xOrg.size(), 0.0);
            for (std::size_t i = 0; i < org->size(); ++i)
                (*org)[i] = t.decC * t.wOrg * t.xOrg[i];
            c.organicLiquid = org;          // the aqueous layer is F*z - organic
        }
        put(std::move(c));
        put(make("reflux", (t.refluxF >= 0.0 ? t.refluxF : t.R * t.D), t.Tdec, 0.0, t.xReflux));
        if (t.hasReturn)
        {
            ColumnReturnHeater h;
            h.F = (t.refluxF >= 0.0 ? t.refluxF : t.R * t.D);  h.aW = t.aW;
            h.T_whole = t.TWhole;  h.T_split = t.TSplit;
            h.x_whole = t.xW;  h.x_split = t.xS;  h.Q_kW = t.Q_heater_kW;
            parts.returnHeater = h;
        }
        return;
    }
    put(make("condensate", t.Vtop, t.Tcond, 0.0, t.xD));
    put(make("reflux", (t.refluxF >= 0.0 ? t.refluxF : t.R * t.D), t.Tcond, 0.0, t.xD));
}

} // namespace Choupo
