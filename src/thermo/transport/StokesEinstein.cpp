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

#include "StokesEinstein.H"

#include "core/Advisory.H"
#include "thermo/ThermoPackage.H"
#include "thermo/LiquidPropertyDoor.H"

#include <cstdio>
#include <limits>
#include <stdexcept>
#include <iostream>

namespace Choupo {
namespace stokesEinstein {

Factor factorFor(const ThermoPackage& thermo, std::size_t iSolvent, scalar T_K)
{
    Factor f;
    f.T = T_K;
    f.solvent = thermo.comp(iSolvent).name();
    //  C435 (4): the case's declared choice overrides the default rule.
    const std::string& mode = thermo.ionDiffusivityMode();
    f.declared = !mode.empty();
    f.reason   = thermo.ionDiffusivityReason();
    if (mode == "none") { f.choice = "none"; return f; }
    if (mode == "stokesEinstein" && !thermo.hasLiquidViscosity())
        throw std::runtime_error("thermoPhysPropDict: `ionDiffusivity { temperatureCorrection"
            " stokesEinstein; }` needs a liquid viscosity to price the correction -- declare"
            " `transport { liquid { viscosity { ... } } }`, or write `temperatureCorrection none;`.");
    f.choice = thermo.hasLiquidViscosity() ? "stokesEinstein" : "none";
    if (!thermo.hasLiquidViscosity()) return f;
    sVector xSolvent(thermo.n(), 0.0);
    xSolvent[iSolvent] = 1.0;
    //  Through the door (C378 slice 0): the same double, recorded under the
    //  unit being solved; the 25 C reference is not a value the unit uses.
    f.mu     = liquidProperty::evaluate(thermo, liquidProperty::Property::viscosity,
                                        T_K, 0.0, xSolvent).value;
    f.muRef  = liquidProperty::evaluateUnrecorded(thermo, liquidProperty::Property::viscosity,
                                                  referenceTemperature, 0.0, xSolvent).value;
    //  The electrodialysis stack's expression, in its order (bit for bit).
    f.value  = (T_K / referenceTemperature) * (f.muRef / f.mu);
    f.priced = true;
    return f;
}

Factor factor(const ThermoPackage& thermo, scalar T_K)
{
    //  The liquid's solvent: the Henry solvent where the package declares
    //  one, else the aqueous solvent from its ONE home (water by default).
    //  C729 S2: a mixed-solvent Henry group names SEVERAL solvents and this
    //  door receives no composition, so the "liquid's solvent" is not one
    //  name here: refused, never the aqueous default in an organic liquid.
    thermo.refuseMixedHenryGroup("ion diffusivity (Stokes-Einstein factor)",
        "the factor is written on the viscosity of ONE solvent and this call"
        " carries no liquid composition to choose it by -- name the solvent"
        " (the unit's own solvent index), or use `formulation diluteSolution`.");
    const std::string solvent = thermo.solventName().empty()
                              ? thermo.aqueousSolventName()
                              : thermo.solventName();
    for (std::size_t i = 0; i < thermo.n(); ++i)
        if (thermo.comp(i).name() == solvent) return factorFor(thermo, i, T_K);
    Factor f;
    f.T = T_K;
    f.solvent = solvent;
    return f;
}

const NamedSource& ionD0Source(Basis b)
{
    return b == Basis::stokesEinstein ? liquidSource::speciesRecordD0
         : b == Basis::atCuration     ? liquidSource::speciesRecordD0AtCuration
                                      : liquidSource::speciesRecordD0Uncorrected;
}

void recordIonD0(const Factor& f)
{
    PropertySourceLog::instance().useHere("liquidDiffusivity",
        ionD0Source(basis(f)), "record",
        took(std::numeric_limits<double>::quiet_NaN()));
}

void announce(const Factor& f, const std::string& locus,
              const std::string& reader, int verbosity)
{
    if (f.T == referenceTemperature) return;           // nothing to correct
    //  C435 (4): which rule applied, and why, in every line.
    const std::string rule = f.declared
        ? " [rule: DECLARED `ionDiffusivity { temperatureCorrection " + f.choice
            + "; }` -- " + f.reason + "]"
        : f.priced
            ? " [rule: the default -- a liquid viscosity is declared, so the correction is on;"
              " `transport { liquid { ionDiffusivity { temperatureCorrection none; reason \"...\"; } } }` switches it off]"
            : " [rule: the default -- no liquid viscosity is declared, so the correction is off]";
    char t[32];
    std::snprintf(t, sizeof(t), "%.2f", static_cast<double>(f.T));
    const std::string key = "stokesEinstein:" + locus + ":" + reader + ":" + t;
    if (f.declared && !f.priced)
    {
        const std::string msg = reader + " at T = " + t + " K: the species records' 25 C D0, NOT"
            " temperature-corrected" + rule;
        if (AdvisoryLog::instance().addAnnouncedOnce(key, "model", "info", locus, msg)
            && verbosity >= 2)
            std::cout << "  [D(T)] " << msg << "\n";
    }
    else if (f.priced)
    {
        char bb[320];
        std::snprintf(bb, sizeof(bb),
            "%s at T = %.2f K: D0(25 C) x Stokes-Einstein (T/T0)(mu(T0)/mu(T))"
            " = %.6f, on the package's liquid viscosity of %s (mu(T) = %.5g,"
            " mu(298.15 K) = %.5g Pa.s)",
            reader.c_str(), static_cast<double>(f.T),
            static_cast<double>(f.value), f.solvent.c_str(),
            static_cast<double>(f.mu), static_cast<double>(f.muRef));
        const std::string b = std::string(bb) + rule;
        if (AdvisoryLog::instance().addAnnouncedOnce(key, "model", "info",
                                                     locus, b)
            && verbosity >= 2)
            std::cout << "  [D(T)] " << b << "\n";
    }
    else
    {
        const std::string msg = reader + " at T = " + t + " K: the species"
            " records' 25 C D0, NOT temperature-corrected -- the case declares"
            " no liquid-viscosity model.  Declare `transport { liquid {"
            " viscosity { model Vogel; } } }` in constant/thermoPhysPropDict"
            " for Stokes-Einstein D(T) = D0 (T/298.15)(mu(298.15)/mu(T))" + rule;
        if (AdvisoryLog::instance().addAnnouncedOnce(key, "approximation",
                                                     "warning", locus, msg)
            && verbosity >= 1)
            std::cout << "  [D(T)] " << msg << "\n";
    }
}

} // namespace stokesEinstein
} // namespace Choupo
