/*---------------------------------------------------------------------------*\
  SystemClassifier -- see SystemClassifier.H.
  Copyright (C) 2026 Vítor Geraldes
  SPDX-License-Identifier: GPL-3.0-or-later
\*---------------------------------------------------------------------------*/

#include "thermo/SystemClassifier.H"

#include <algorithm>
#include "thermo/Component.H"

namespace Choupo {

SystemClassification classifySystem(const std::vector<Component>& comps,
                                    const std::vector<std::string>& names,
                                    const std::string& declaredSolvent,
                                    const std::string& activitySet,
                                    const std::vector<std::string>& setSolvents)
{
    using Kind = ComponentClassification::Kind;
    SystemClassification sc;
    sc.components.reserve(names.size());

    for (std::size_t i = 0; i < names.size(); ++i)
    {
        ComponentClassification cc;
        cc.name = names[i];
        const Component& c = comps[i];

        if (names[i] == declaredSolvent)
        {
            cc.kind = Kind::AqueousSolvent;
            cc.note = names[i] + ": declared aqueous solvent -- Raoult"
                      " convention (a_w * psat)";
        }
        else if (c.aqueousSpeciationDeclared()
                 && c.aqueousSpeciation() != "none")
        {
            cc.kind = Kind::MolecularReactive;
            cc.speciationSet = c.aqueousSpeciation();
            const bool setSolvent = !activitySet.empty()
                && std::find(setSolvents.begin(), setSolvents.end(), names[i])
                   != setSolvents.end();
            cc.note = names[i] + ": molecular reactive (aqueousSpeciation "
                      + cc.speciationSet + ") -- "
                      + (setSolvent
                         ? "symmetric solvent, pure-liquid reference, set "
                           + activitySet + ", tied to the network"
                         : std::string("Henry convention, molal,"
                           " tied to the network"));
        }
        else if (c.aqueousSpeciationDeclared() && c.role() == "solute")
        {
            //  A dissolved gas: nonionising, but its VLE home is the
            //  gas-liquid record (Henry convention) -- classifying it onto
            //  the Raoult backbone would price it by a psat it may not
            //  even have (supercritical CH4).
            cc.kind = Kind::HenrySolute;
            cc.note = names[i] + ": dissolved-gas solute -- Henry"
                      " convention (gas-liquid record), nonionising";
        }
        else if (c.aqueousSpeciationDeclared())        // == "none"
        {
            cc.kind = Kind::MolecularNonionising;
            //  Nonionising says what it does in the SPECIATION network.  What
            //  it does in the LIQUID is a second fact, and for a permanent gas
            //  the two point different ways: it is nonionising AND it has no
            //  pure liquid to reference, so it is not a backbone co-volatile
            //  and the note must not claim Raoult (2026-07-27).
            cc.note = names[i] + (c.isNoncondensable()
                      ? ": permanent gas (noncondensable), nonionising in"
                        " aqueous speciation -- Henry rung through its"
                        " gas-liquid record, not the Raoult backbone"
                      : ": molecular condensable, nonionising in"
                        " aqueous speciation -- Raoult convention on the"
                        " backbone");
        }
        else if (c.hasAqueousMapping())
        {
            cc.kind = Kind::ApparentElectrolyte;
            cc.note = names[i] + ": apparent electrolyte (typed bridge to"
                      " ionic species)";
        }
        else if (c.isNonvolatile())
        {
            cc.kind = Kind::Nonvolatile;
            cc.note = names[i] + ": nonvolatile (no aqueous role declared)";
        }
        else
        {
            cc.kind = Kind::Unknown;
            cc.note = names[i] + ": aqueous-speciation fact ABSENT (UNKNOWN)";
        }
        sc.components.push_back(cc);
    }

    for (const auto& cc : sc.components)
        if (cc.kind == Kind::MolecularReactive
         || cc.kind == Kind::ApparentElectrolyte)
            sc.electrolyteSystem = true;

    for (const auto& cc : sc.components)
        sc.report.push_back("[resolver] " + cc.note);

    //  An UNKNOWN molecular component may not coexist with an electrolyte
    //  network: the classifier cannot tell a spectator from a missing acid.
    if (sc.electrolyteSystem)
        for (const auto& cc : sc.components)
            if (cc.kind == Kind::Unknown)
                sc.refusals.push_back(
                    "component '" + cc.name + "' carries NO aqueous-speciation"
                    " fact, inside an electrolyte system -- curate"
                    " `aqueousSpeciation none;` (a molecular non-participant)"
                    " or `aqueousSpeciation <setName>;` (its canonical"
                    " equilibrium set) on the component record.");

    return sc;
}

} // namespace Choupo
