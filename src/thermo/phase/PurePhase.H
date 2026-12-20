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
Class
    Choupo::PurePhase, Choupo::PurePhaseLaw

Description
    The ONE door for a component's pure-phase properties (named-phases
    design, slice S1a; docs design Rev 1, sec. 4).  A caller names a phase
    ("gas" | "liquid" | "solid") of component i and asks for exactly the
    quantity it needs: h(), s(), g(), cp(), v().  NOTHING is computed unless
    it is asked for -- a record with an enthalpy datum and no entropy datum
    answers h() and refuses s() by name, as Component does today.

    S1a registers two laws and both WRAP the existing arithmetic:

        datum           -- the record carries the rung of that phase
                           (standardThermochemistry top level or sub-block);
        legacyCrossing  -- the record names no such rung; the value is the
                           298 K phase-change crossing Component walks today.

    `vaporisation` anchors the LIQUID to the gas datum by the record's sourced
    enthalpy (standardThermochemistry { vaporisation { dH_298; } }); it forwards
    like the two above.  Two laws anchor a crystal elsewhere: `fusion` to its liquid (FusionLaw.H)
    and `dissolution` to its dissolved ions (DissolutionAnchor.H).

    The first two CALL Component::h_formation / s_formation / g_formation unchanged.
    No arithmetic lives here, so every value is bit-equal to the direct call.

    cp() reads the phase's own heat-capacity model and refuses by name when
    the record has none.  v() is refused in S1a (no law carries a volume).
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"
#include "thermo/Component.H"

#include <cstddef>
#include <string>

namespace Choupo {

struct PhaseId
{
    std::size_t comp = 0;        // index in the ThermoPackage
    std::string name;            // "gas" | "liquid" | "solid"
};

class PurePhaseLaw
{
public:
    virtual ~PurePhaseLaw() = default;
    virtual scalar h(const Component&, const std::string& phase, scalar T, scalar P) const = 0;
    virtual scalar s(const Component&, const std::string& phase, scalar T, scalar P) const = 0;
    virtual scalar g(const Component&, const std::string& phase, scalar T, scalar P) const = 0;
    virtual scalar cp(const Component&, const std::string& phase, scalar T, scalar P) const;
    virtual scalar v(const Component&, const std::string& phase, scalar T, scalar P) const;
    virtual const char* anchor() const = 0;      // "datum" | "legacyCrossing" | "vaporisation" | "fusion" | "dissolution"
};

//  A cheap value handle: component, phase name, the law that prices it.
class PurePhase
{
public:
    //  The law is chosen by the record: `datum` when it carries the phase's
    //  rung, `vaporisation` when it bridges the liquid by a datum, `fusion` / `dissolution` when it anchors the solid to its liquid
    //  or to its dissolved ions, `legacyCrossing` otherwise.
    static PurePhase of(const Component& c, const std::string& phase);

    scalar h (scalar T, scalar P = 0.0) const { return law_->h (*c_, phase_, T, P); }
    scalar s (scalar T, scalar P = 0.0) const { return law_->s (*c_, phase_, T, P); }
    scalar g (scalar T, scalar P = 0.0) const { return law_->g (*c_, phase_, T, P); }
    scalar cp(scalar T, scalar P = 0.0) const { return law_->cp(*c_, phase_, T, P); }
    scalar v (scalar T, scalar P = 0.0) const { return law_->v (*c_, phase_, T, P); }
    const char* anchor() const { return law_->anchor(); }
    const std::string& phase() const { return phase_; }

private:
    PurePhase(const Component& c, const PurePhaseLaw& l, const std::string& p)
        : c_(&c), law_(&l), phase_(p) {}
    const Component*    c_;
    const PurePhaseLaw* law_;
    std::string         phase_;
};

} // namespace Choupo
