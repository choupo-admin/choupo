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

scalar IonVolume::molarVolume(scalar T, scalar) const
{
    const DictPtr rec = speciesOf(comp().name());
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
    return "the ions' standard-state partial molar volumes V0 (Millero 1971, conventional"
           " scale), added to the water's volume with no concentration term";
}

} // namespace liquidProperty
} // namespace Choupo
