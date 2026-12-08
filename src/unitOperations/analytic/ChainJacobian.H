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
Class
    Choupo::analytic::ChainView

Description
    What an analytic unit hands the recycle loop after its solve (C587
    S-C1): the derivative of each material outlet stream's variables
    (component flows, T, P -- the tear convention) with respect to each
    inlet stream's variables, at the solved point, by NAME of stream.  The
    tear Jacobian is the CHAIN PRODUCT of these blocks around the loop
    (Flowsheet, `recycleJacobian chain;`).  PROVISIONAL, like the
    interface it is built from (AnalyticUnit.H).

    A unit keeps its view after solve() (UnitOperation::chainView()) ONLY
    while recording is on (setChainRecording): the sensitivities cost
    residual evaluations nobody asked for on the default path.  A view that
    cannot be built says why (available = false) and the loop differences
    that unit alone instead, announced.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"
#include "unitOperations/analytic/AnalyticUnit.H"

#include <map>
#include <memory>
#include <string>
#include <vector>

namespace Choupo::analytic
{

struct ChainView
{
    bool        available = false;
    std::string why;                    // when not available
    std::string regime;                 // printed
    std::size_t nComp = 0;              // streams carry nComp + 2 variables
    //  an inlet named "" is THE unit's single input (the augmented unit
    //  dictionary does not carry the stream names; the flowsheet binds it)
    std::vector<std::string> inStreams, outStreams;
    //  L[ko*(nComp+2)+v][ki*(nComp+2)+w] = d out(ko).var(v) / d in(ki).var(w)
    std::vector<sVector> L;
    Derivative  derivative = Derivative::finiteDifference;
    std::size_t residualCalls = 0;      // spent building it
};

//  Recording switch (thread-local).  Off by default.
bool chainRecording();
void setChainRecording(bool on);

//  The views of the units solved while recording, by unit name.
void recordChainView(const std::string& unit, std::shared_ptr<const ChainView> v);
const std::map<std::string, std::shared_ptr<const ChainView>>& chainViews();
void clearChainViews();

//  Assemble a view from a unit's sensitivities.
//    outRow[ko]  : first row of outlet stream ko in the unit's outlet vector
//    inCols[ki]  : nComp + 2 column indices into the SensitivityResult
//                  (Inlet then Design columns), -1 = no dependence
std::shared_ptr<ChainView>
makeChainView(const SensitivityResult& s, const std::string& regime,
              std::size_t nComp,
              const std::vector<std::string>& outStreams,
              const std::vector<std::size_t>& outRow,
              const std::vector<std::string>& inStreams,
              const std::vector<std::vector<long>>& inCols,
              Derivative derivative, std::size_t residualCalls);

std::shared_ptr<ChainView> unavailableChainView(const std::string& why);

//  THE DESIGN VIEW (C587 S-B4a, `method columnRelaxation;`): what the outer
//  driver reads after one solve of a one-unit case -- the unit's
//  sensitivities to its Design variables (reflux ratio, distillate rate, the
//  reflux and feed shares) as a VALUE, with the names of the columns and of
//  the outlet functions.  Recorded only while design recording is on
//  (thread-local, off by default); nothing is printed and no number of the
//  solve moves.  `available = false` names why (a refused regime, a run that
//  did not converge): the driver then counts a FAILED evaluation.
struct DesignRecord
{
    bool        available = false;
    std::string why;
    std::string regime;
    SensitivityResult        s;
    std::vector<std::string> outletNames;
    std::size_t nComp = 0;
    std::vector<std::string> components;
};
bool designRecording();
void setDesignRecording(bool on);
void recordDesign(const std::string& unit, std::shared_ptr<const DesignRecord> r);
const std::map<std::string, std::shared_ptr<const DesignRecord>>& designRecords();
void clearDesignRecords();

} // namespace Choupo::analytic
