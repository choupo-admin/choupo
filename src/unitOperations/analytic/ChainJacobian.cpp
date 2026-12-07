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

#include "unitOperations/analytic/ChainJacobian.H"

#include <map>
#include <memory>

namespace Choupo::analytic
{

namespace
{
thread_local bool g_recording = false;
thread_local std::map<std::string, std::shared_ptr<const ChainView>> g_views;
}

bool chainRecording() { return g_recording; }
void setChainRecording(bool on) { g_recording = on; }
void recordChainView(const std::string& unit, std::shared_ptr<const ChainView> v)
{ g_views[unit] = std::move(v); }
const std::map<std::string, std::shared_ptr<const ChainView>>& chainViews()
{ return g_views; }
void clearChainViews() { g_views.clear(); }

namespace
{
thread_local bool g_designRecording = false;
thread_local std::map<std::string, std::shared_ptr<const DesignRecord>> g_design;
}
bool designRecording() { return g_designRecording; }
void setDesignRecording(bool on) { g_designRecording = on; }
void recordDesign(const std::string& unit, std::shared_ptr<const DesignRecord> r)
{ g_design[unit] = std::move(r); }
const std::map<std::string, std::shared_ptr<const DesignRecord>>& designRecords()
{ return g_design; }
void clearDesignRecords() { g_design.clear(); }

std::shared_ptr<ChainView> unavailableChainView(const std::string& why)
{
    auto v = std::make_shared<ChainView>();
    v->available = false;
    v->why = why;
    return v;
}

std::shared_ptr<ChainView>
makeChainView(const SensitivityResult& s, const std::string& regime,
              std::size_t nComp,
              const std::vector<std::string>& outStreams,
              const std::vector<std::size_t>& outRow,
              const std::vector<std::string>& inStreams,
              const std::vector<std::vector<long>>& inCols,
              Derivative derivative, std::size_t residualCalls)
{
    if (s.status != Status::ok)
        return unavailableChainView(s.message.empty()
            ? std::string("the unit's regime was left") : s.message);
    const std::size_t m = nComp + 2;
    auto v = std::make_shared<ChainView>();
    v->available = true;
    v->regime = regime;
    v->nComp = nComp;
    v->inStreams = inStreams;
    v->outStreams = outStreams;
    v->derivative = derivative;
    v->residualCalls = residualCalls;
    v->L.assign(outStreams.size() * m, sVector(inStreams.size() * m, 0.0));
    for (std::size_t ko = 0; ko < outStreams.size(); ++ko)
        for (std::size_t a = 0; a < m; ++a)
            for (std::size_t ki = 0; ki < inStreams.size(); ++ki)
                for (std::size_t b = 0; b < m; ++b)
                {
                    const long c = inCols[ki][b];
                    if (c < 0) continue;
                    v->L[ko * m + a][ki * m + b] =
                        s.dOutlet[outRow[ko] + a][static_cast<std::size_t>(c)];
                }
    return v;
}

} // namespace Choupo::analytic
