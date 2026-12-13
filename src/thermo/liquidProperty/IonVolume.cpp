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

#include "IonVolume.H"

#include "thermo/PropertyDomainError.H"
#include "thermo/ThermoPackage.H"
#include "thermo/electrolyte/SaltFromCatalogue.H"

#include <cstdio>
#include <string>
#include <vector>

namespace Choupo {
namespace liquidProperty {

namespace {

DictPtr speciesOf(const std::string& name)
{
    try { return electrolyte::findAqueousSpecies(name); }
    catch (const std::exception&) { return nullptr; }     // sealed case without the record
}

} // namespace

//  C661 slice C1: a strong acid or base the reactive package prices on its
//  ION-DERIVED leg (ThermoPackage::onIonDerivedLeg: NaOH -> Na + OH) is, in
//  the liquid, its ions: its volume is the electroneutral sum of their V0,
//  the same bridge its enthalpy uses.  Every bridge species must carry V0.
bool IonVolume::availableByBridge(const Component& c, std::string& why)
{
    if (!c.hasAqueousMapping())
    {
        why = "'" + c.name() + "' declares no bridge to aqueous species";
        return false;
    }
    for (const auto& s : c.aqueousMapping())
    {
        const DictPtr rec = speciesOf(s.species.key);
        if (!rec || !rec->found("V0"))
        {
            why = "'" + c.name() + "' dissociates to '" + s.species.key + "', which has no"
                  " `volumetric { V0 }` in its species record, so ionVolume cannot"
                  " price the electrolyte through its ions and no volume is planted";
            return false;
        }
    }
    return true;
}

bool IonVolume::available(const std::string& name, std::string& why)
{
    const DictPtr rec = speciesOf(name);
    if (!rec)
    {
        why = "'" + name + "' has no aqueous species record (species/" + name + ".dat)";
        return false;
    }
    if (!rec->found("V0"))
    {
        why = "'" + name + "' has a species record but no `volumetric { V0 }` block"
              " (a curation act: Millero 1971 or another cited primary), so ionVolume"
              " cannot price it and no volume is planted";
        return false;
    }
    return true;
}

namespace {

scalar v0Of(const std::string& species, const std::string& forComp, scalar T)
{
    const DictPtr rec = speciesOf(species);
    if (!rec || !rec->found("V0"))
        throw PropertyDomainError(PropertyDomainError::Kind::missingDatum,
            "liquid density: ionVolume has no V0 for '" + species + "' (bridge of '"
            + forComp + "')",
            "a `volumetric { V0 }` block in its species record");
    if (rec->found("Trange"))
    {
        const auto tr = rec->lookupList("Trange");
        if (tr.size() == 2 && (T < tr[0] || T > tr[1]))
        {
            char b[240];
            std::snprintf(b, sizeof b, "liquid density: ionVolume of '%s' (bridge of '%s') is"
                          " the 25 C standard-state volume, valid for T in (%.0f, %.0f) K per"
                          " its record; asked at %.2f K.", species.c_str(), forComp.c_str(),
                          tr[0], tr[1], T);
            throw PropertyDomainError(PropertyDomainError::Kind::outsideHardDomain, b,
                "a measured density for the solution (`use method`), or V0(T) in the record");
        }
    }
    return rec->lookupScalar("V0") * 1.0e-6;                  // cm3/mol -> m3/mol
}

} // namespace

scalar IonVolume::molarVolume(scalar T, scalar) const
{
    const DictPtr rec = speciesOf(comp().name());
    if (!rec && comp().hasAqueousMapping())
    {
        //  the dissociating electrolyte: electroneutral sum over its bridge
        scalar v = 0.0;
        for (const auto& s : comp().aqueousMapping())
            v += s.nu * v0Of(s.species.key, comp().name(), T);
        return v;
    }
    if (!rec || !rec->found("V0"))
        throw PropertyDomainError(PropertyDomainError::Kind::missingDatum,
            "liquid density: ionVolume has no V0 for '" + comp().name() + "'",
            "a `volumetric { V0 }` block in its species record");
    if (rec->found("Trange"))
    {
        const auto tr = rec->lookupList("Trange");
        if (tr.size() == 2 && (T < tr[0] || T > tr[1]))
        {
            char b[200];
            std::snprintf(b, sizeof b, "liquid density: ionVolume of '%s' is the 25 C"
                          " standard-state volume, valid for T in (%.0f, %.0f) K per its record;"
                          " asked at %.2f K.", comp().name().c_str(), tr[0], tr[1], T);
            throw PropertyDomainError(PropertyDomainError::Kind::outsideHardDomain, b,
                "a measured density for the solution (`use method`), or V0(T) in the record");
        }
    }
    return rec->lookupScalar("V0") * 1.0e-6;                  // cm3/mol -> m3/mol
}

std::string IonVolume::routeWords(const std::vector<std::string>& statedAt) const
{
    (void)statedAt;
    if (!speciesOf(comp().name()) && comp().hasAqueousMapping())
    {
        std::string b;
        for (const auto& s : comp().aqueousMapping())
            b += (b.empty() ? "" : " + ") + s.species.key;
        return "the dissociating electrolyte " + comp().name() + " priced through its ions ("
               + b + "): the sum of their standard-state partial molar volumes V0 (Millero"
               " 1971, conventional scale; the electroneutral sum is physical), added to the"
               " water's volume with no concentration term";
    }
    return "the ions' standard-state partial molar volumes V0 (Millero 1971, conventional"
           " scale), added to the water's volume with no concentration term";
}

} // namespace liquidProperty
} // namespace Choupo
