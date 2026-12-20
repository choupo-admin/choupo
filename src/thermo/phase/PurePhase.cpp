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
    Choupo::PurePhase (implementation) -- see PurePhase.H
\*---------------------------------------------------------------------------*/

#include "thermo/phase/PurePhase.H"
#include "thermo/ThermoPackage.H"
#include "thermo/heatCapacity/HeatCapacityModel.H"

#include "core/Advisory.H"

#include <iomanip>
#include <iostream>
#include <sstream>
#include <stdexcept>

namespace Choupo {

namespace {

//  The rung of the record that a phase word reads (Component.H hasRung).
const char* rungOf(const std::string& phase)
{
    if (phase == "gas")    return "idealGas";
    if (phase == "liquid") return "pureLiquid";
    if (phase == "solid")  return "pureSolid";
    return "";
}

//  S1c: a solid priced by the legacy crossing says so, once per component
//  (per process on the console, per pass in the advisory log).  The entry is
//  raised where a crossing quantity is asked, never at construction.
void announceLegacySolid(const Component& c)
{
    const std::string msg = "solid '" + c.name() + "' is priced by the legacy 298 K"
        " phase-change crossing (the record names no solid phase with its own"
        " thermochemistry); its enthalpy, entropy and Gibbs energy are not anchored"
        " to a measured solid datum";
    if (AdvisoryLog::instance().addAnnouncedOnce("legacySolid:" + c.name(),
            "approximation", "warning", "component '" + c.name() + "'", msg))
        std::cerr << "[approximation] component '" << c.name() << "': " << msg << "\n";
}

//  Both S1a laws forward to Component, unchanged.
class ForwardingLaw : public PurePhaseLaw
{
public:
    ForwardingLaw(const char* a, bool legacy) : anchor_(a), legacy_(legacy) {}
    scalar h(const Component& c, const std::string& p, scalar T, scalar) const override
    { note(c, p); return c.h_formation(T, p); }
    scalar s(const Component& c, const std::string& p, scalar T, scalar) const override
    { note(c, p); return c.s_formation(T, p); }
    scalar g(const Component& c, const std::string& p, scalar T, scalar) const override
    { note(c, p); return c.g_formation(T, p); }
    const char* anchor() const override { return anchor_; }
private:
    void note(const Component& c, const std::string& p) const
    { if (legacy_ && p == "solid") announceLegacySolid(c); }
    const char* anchor_;
    bool legacy_;
};

const ForwardingLaw& datumLaw()
{ static const ForwardingLaw l("datum", false); return l; }
const ForwardingLaw& legacyCrossingLaw()
{ static const ForwardingLaw l("legacyCrossing", true); return l; }

//  The `vaporisation` anchor: the liquid is the gas datum less the record's
//  sourced dH_298, its entropy tied to the record's Psat.  The arithmetic is
//  Component's (datumBridge298), forwarded like the two above.
const ForwardingLaw& vaporisationLaw()
{ static const ForwardingLaw l("vaporisation", false); return l; }

//  The `fusion` anchor (named-phases S2): the crystal is the record's LIQUID
//  minus dG_fus(T) of the record's fusion law.  h and s forward to Component,
//  whose solid branch reads the same law (one arithmetic, no copy); cp is the
//  liquid's less d(dH_fus)/dT; v is the record's crystal molar volume.
class FusionAnchorLaw : public ForwardingLaw
{
public:
    FusionAnchorLaw() : ForwardingLaw("fusion", false) {}
    scalar cp(const Component& c, const std::string&, scalar T, scalar) const override
    {
        if (!c.hasCpLiquid())
            throw std::runtime_error("PurePhase: fusion anchor of '" + c.name()
                + "' needs the liquid heat-capacity law");
        return c.cpLiquid().Cp(T) - c.fusionLaw().dCpfus(T);
    }
    scalar v(const Component& c, const std::string&, scalar, scalar) const override
    {
        if (!(c.fusionLaw().molarVolume() > 0.0))
            throw std::runtime_error("PurePhase: solidPhases." + c.fusionPhase()
                + " of '" + c.name() + "' declares no `molarVolume`");
        return c.fusionLaw().molarVolume();
    }
};

const FusionAnchorLaw& fusionLaw()
{ static const FusionAnchorLaw l; return l; }

//  The `dissolution` anchor (named-phases S4b): H and S at 298.15 K from the
//  ions, carried to T by the CRYSTAL's own heat capacity.  A record without
//  one is refused: neither the liquid's Cp nor zero stands in for it.
class DissolutionAnchorLaw : public PurePhaseLaw
{
public:
    scalar h(const Component& c, const std::string&, scalar T, scalar) const override
    {
        const HeatCapacityModel& cps = crystalCp(c);
        const scalar h298 = c.dissolutionAnchor().h298();
        announce(c, h298);
        return h298 + cps.H(T, 298.15);
    }
    scalar s(const Component& c, const std::string&, scalar T, scalar) const override
    {
        const scalar s298 = c.dissolutionAnchor().s298();
        return s298 + crystalCp(c).S(T, 298.15);
    }
    scalar g(const Component& c, const std::string& p, scalar T, scalar P) const override
    { return h(c, p, T, P) - T * s(c, p, T, P); }
    const char* anchor() const override { return "dissolution"; }
private:
    static const HeatCapacityModel& crystalCp(const Component& c)
    {
        if (!c.hasCpSolid())
            throw std::runtime_error("Component '" + c.name() + "': the enthalpy and"
                " entropy of solidPhases." + c.dissolutionAnchor().phase() + " are"
                " anchored to its dissolved ions at 298.15 K and need the crystal's"
                " `solidHeatCapacity {}`, which the record does not carry");
        return c.cpSolid();
    }
    static void announce(const Component& c, scalar h298)
    {
        const DissolutionAnchor& a = c.dissolutionAnchor();
        std::ostringstream o;
        o << "crystal " << a.phase() << ": H(298.15 K) = Sum nu hfAq -"
             " dissolutionEnthalpy = " << std::fixed << std::setprecision(3)
          << h298 * 1.0e-3 << " kJ/mol, dissolutionEnthalpy = "
          << a.dHdiss() * 1.0e-3 << " kJ/mol";
        if (AdvisoryLog::instance().addAnnouncedOnce(
                "dissolutionAnchor:" + c.name(), "thermo", "info",
                "component '" + c.name() + "'", o.str()))
            std::cerr << "[thermo] " << c.name() << " " << o.str() << "\n";
    }
};

const DissolutionAnchorLaw& dissolutionLaw()
{ static const DissolutionAnchorLaw l; return l; }

} // namespace

scalar PurePhaseLaw::cp(const Component& c, const std::string& phase, scalar T, scalar) const
{
    if (phase == "solid")
    {
        if (!c.hasCpSolid())
            throw std::runtime_error("PurePhase: component '" + c.name()
                + "' has no solid heat-capacity law (solidHeatCapacity {})");
        return c.cpSolid().Cp(T);
    }
    if (phase == "liquid")
    {
        if (!c.hasCpLiquid())
            throw std::runtime_error("PurePhase: component '" + c.name()
                + "' has no liquid heat-capacity law");
        return c.cpLiquid().Cp(T);
    }
    if (phase == "gas")
    {
        if (!c.hasCpIdealGas())
            throw std::runtime_error("PurePhase: component '" + c.name()
                + "' has no ideal-gas heat-capacity law");
        return c.cpIdealGas().Cp(T);
    }
    throw std::runtime_error("PurePhase: unknown phase '" + phase + "' for component '"
        + c.name() + "'");
}

scalar PurePhaseLaw::v(const Component& c, const std::string& phase, scalar, scalar) const
{
    throw std::runtime_error("PurePhase: the " + std::string(anchor()) + " law of component '"
        + c.name() + "' (" + phase + ") carries no molar volume");
}

PurePhase PurePhase::of(const Component& c, const std::string& phase)
{
    if (phase == "solid" && c.hasFusionLaw() && !c.hasRung("pureSolid"))
        return PurePhase(c, fusionLaw(), phase);
    if (phase == "solid" && c.hasDissolutionAnchor())
        return PurePhase(c, dissolutionLaw(), phase);
    if (phase == "liquid" && c.hasVaporisationDatum())
        return PurePhase(c, vaporisationLaw(), phase);
    const char* r = rungOf(phase);
    const bool datum = (r[0] != '\0') && c.hasRung(r);
    return PurePhase(c, datum ? static_cast<const PurePhaseLaw&>(datumLaw())
                              : static_cast<const PurePhaseLaw&>(legacyCrossingLaw()), phase);
}

PurePhase ThermoPackage::purePhase(const PhaseId& id) const
{
    return PurePhase::of(comp(id.comp), id.name);
}

PurePhase ThermoPackage::purePhase(std::size_t i, const std::string& phase) const
{
    return PurePhase::of(comp(i), phase);
}

} // namespace Choupo
